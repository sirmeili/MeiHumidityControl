"""The run log: each finished run, with its kind, start, end, peak, end reason and
decision text, as the Status sensor's `run_log` attribute. Through the step only."""

from datetime import timedelta

import pytest

from custom_components.meihumiditycontrol.core import (
    Alert,
    Config,
    FanOff,
    FanOn,
    Started,
    Tuning,
    dump_state,
    load_state,
    step,
)

from driver import T0, Bathroom, ramp


def settled_room(tuning=None, config=None, humidity=60):
    room = Bathroom(tuning, config)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


BEDROOM = Config(has_reference=True, reference_name="the bedroom")


def humid_run(tuning=None, reference=45):
    """A humid run that levels off at 63%, well short of a shower."""
    room = Bathroom(tuning, BEDROOM)
    room.reference(reference)
    room.humidity(60)
    room.play(10, 60)
    room.play(10, ramp(60, 0.4, top=63))
    assert room.status.value == "humid", "no humid run started"
    return room


def ended(room) -> float:
    """When the (only) run's fan went off, in minutes since T0."""
    [off] = room.times_of(FanOff)
    return off


def run_log(room) -> list[dict]:
    return room.status.attributes["run_log"]


def at(minutes: float):
    return T0 + timedelta(minutes=minutes)


def near(minutes: float):
    """A time within a step (30 s) of `minutes` after T0."""
    return pytest.approx(at(minutes), abs=timedelta(seconds=30))


def test_nothing_is_logged_before_a_run_ends():
    room = settled_room()
    assert run_log(room) == []

    room.play(13, ramp(60, 2, top=85))
    assert room.status.value == "shower"
    assert run_log(room) == []


def test_a_shower_run_that_settles_is_logged():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    started = room.status.attributes["started_at"]
    room.play(40, lambda t: max(85 - t, 70))
    assert room.status.value == "idle"
    [off] = room.times_of(FanOff)

    [entry] = run_log(room)
    assert entry["kind"] == "shower"
    assert entry["start"] == started
    assert entry["end"] == at(off)
    assert entry["peak"] == 85
    assert entry["end_reason"] == "settled"
    assert entry["decision"] == room.status.attributes["last_decision"]
    assert entry["decision"].startswith("Off: settled at 70%")
    assert entry["not_clearing_at"] is None


def test_a_humid_run_back_to_the_reference_is_logged():
    room = humid_run()
    started = room.status.attributes["started_at"]
    room.play(40, lambda t: max(63 - t, 48))
    room.reference(45)

    [entry] = run_log(room)
    assert entry["kind"] == "humid"
    assert entry["start"] == started
    assert entry["end"] == at(ended(room))
    assert entry["peak"] == 63
    assert entry["end_reason"] == "back_to_reference"
    assert entry["decision"] == "Off: back within 5% of the bedroom"


def test_a_humid_run_not_helping_is_logged():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2))
    room.play(30, 63)

    [entry] = run_log(room)
    assert entry["kind"] == "humid"
    assert entry["end"] == at(ended(room))
    assert entry["end_reason"] == "not_helping"
    assert entry["decision"] == "Off: not helping, humidity down less than 2% after 20 min"


def test_a_humid_run_not_clear_in_time_is_logged():
    room = humid_run(Tuning(give_up_after=100, alert_after_shower=30))
    start = room.status.attributes["start_humidity"]
    room.play(60, lambda t: max(63 - t, start - 3))  # helping, but never clear

    [entry] = run_log(room)
    assert entry["kind"] == "humid"
    assert entry["end"] == at(ended(room))
    assert entry["end_reason"] == "not_clear_in_time"
    assert entry["decision"] == "Off: no shower and not clear after 30 min"


def test_a_manual_run_whose_time_is_up_is_logged_with_its_peak():
    room = settled_room(Tuning(manual_run_time=20), humidity=50)
    room.fan_turned_on()
    started = room.now
    # Up to 58% and back down to 54%: never humid enough to convert.
    room.play(25, lambda t: 50 + t / 2 if t <= 16 else max(58 - (t - 16), 54))

    [entry] = run_log(room)
    assert entry["kind"] == "manual"
    assert entry["start"] == started
    assert entry["end"] == at(ended(room))
    assert entry["end"] == started + timedelta(minutes=20)
    assert entry["peak"] == 58
    assert entry["end_reason"] == "time_up"
    assert entry["decision"] == "Off: manual run time of 20 min is up"


def test_a_shower_run_not_clearing_then_extra_time_up_is_logged_with_its_alert_time():
    room = settled_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    room.play(13, ramp(60, 2, top=85))
    started = room.status.attributes["started_at"]
    room.humidity(82)
    room.play(120, 82)
    [alerted] = room.times_of(Alert)

    [entry] = run_log(room)
    assert entry["kind"] == "shower"
    assert entry["start"] == started
    assert entry["end"] == at(ended(room))
    assert entry["peak"] == 85
    assert entry["not_clearing_at"] == at(alerted)
    assert entry["end_reason"] == "extra_time_up"
    assert entry["decision"] == "Off: still 82% after 60 min of extra run time"


def test_a_run_ended_by_the_overall_cap_is_logged():
    room = settled_room(Tuning(never_run_longer_than=180))
    room.play(13, ramp(60, 2, top=85))
    [fan_on] = room.times_of(FanOn)
    room.play(200, 85)

    [entry] = run_log(room)
    assert entry["kind"] == "shower"
    assert entry["end"] == near(fan_on + 180)
    assert entry["not_clearing_at"] == entry["end"]  # the alert goes with the cap
    assert entry["end_reason"] == "overall_cap"
    assert entry["decision"] == "Off: on for 180 min, the longest allowed"


def test_a_run_ended_by_stop_is_logged():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.press_stop()

    [entry] = run_log(room)
    assert entry["kind"] == "shower"
    assert entry["end"] == room.now
    assert entry["end_reason"] == "stopped"
    assert entry["decision"] == "Off: stopped"


def test_stop_while_idle_logs_nothing():
    room = settled_room()
    room.press_stop()

    assert run_log(room) == []


def test_runs_are_logged_oldest_first():
    room = settled_room(Tuning(manual_run_time=20), humidity=50)
    room.press_run()
    room.play(30, 50)
    room.play(13, ramp(50, 2, top=85))
    room.press_stop()

    assert [e["kind"] for e in run_log(room)] == ["manual", "shower"]


def test_entries_drop_off_once_they_ended_more_than_24_hours_ago():
    room = settled_room(Tuning(manual_run_time=20), humidity=50)
    room.press_run()
    room.play(30, 50)
    [first] = run_log(room)
    room.press_run()
    room.play(30, 50)
    assert len(run_log(room)) == 2

    room.wait((first["end"] + timedelta(hours=24) - room.now).total_seconds())
    room.tick()
    assert len(run_log(room)) == 2  # exactly 24 hours: still kept

    room.wait(30)
    room.tick()
    assert [e["start"] for e in run_log(room)] == [first["start"] + timedelta(minutes=30)]


# -- restarts -------------------------------------------------------------------------


def test_the_run_log_survives_a_restart():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.press_stop()
    before = run_log(room)

    room.restart(down_for=5)

    assert run_log(room) == before


def test_a_state_saved_without_a_run_log_loads_with_an_empty_one():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.press_stop()
    saved = dump_state(room.state)
    del saved["state"]["run_log"]  # as saved before the run log

    _, _, status = step(load_state(saved), Started(fan_on=False), room.now, Tuning(), Config())

    assert status.attributes["run_log"] == []
