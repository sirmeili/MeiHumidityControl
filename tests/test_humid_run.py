"""Humid runs: started by the bathroom being above the reference and rising.

Through the step interface only.
"""

from datetime import timedelta

import pytest

from custom_components.meihumiditycontrol.core import Config, FanOff, FanOn, Tuning

from driver import Bathroom, ramp

BEDROOM = Config(has_reference=True, reference_name="the bedroom")


def humid_day(tuning=None, reference=45, humidity=60):
    """A bathroom settled at `humidity`, with the bedroom at `reference`."""
    room = Bathroom(tuning, BEDROOM)
    room.reference(reference)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


def first_time(room, predicate):
    return next(t for t, status in room.statuses if predicate(status))


# -- starting -------------------------------------------------------------------


def test_above_the_reference_and_rising_for_two_minutes_starts_a_humid_run():
    room = humid_day()  # 15% above the bedroom, flat: nothing yet
    assert room.actions() == []

    room.play(10, ramp(60, 0.4))  # rising at the reference rise rate or more

    assert len(room.times_of(FanOn)) == 1
    rising_from = first_time(room, lambda s: s.rate is not None and s.rate >= 0.3)
    assert room.times_of(FanOn)[0] - rising_from == pytest.approx(2, abs=0.5)
    assert room.status.value == "humid"
    assert room.status.attributes["reason"] == "above_reference"
    assert room.status.attributes["shower_run"] is False


def test_a_humid_runs_stop_target_follows_the_live_reference():
    room = humid_day()
    assert room.status.attributes["stop_target"] is None  # no run yet

    room.play(10, ramp(60, 0.4))
    assert room.status.value == "humid"
    assert room.status.attributes["stop_target"] == 50

    room.reference(47)
    assert room.status.attributes["stop_target"] == 52


def test_humid_but_rising_slower_than_the_reference_rise_rate_starts_nothing():
    room = humid_day(Tuning(reference_rise_rate=0.3))
    room.play(20, ramp(60, 0.2))

    assert room.actions() == []
    assert room.status.value == "idle"


def test_rising_but_not_far_enough_above_the_reference_starts_nothing():
    room = humid_day(Tuning(above_reference_to_start=10), reference=52)
    room.play(5, ramp(60, 0.4, top=62))  # at most 10% above the bedroom

    assert room.actions() == []


def test_above_the_reference_needs_a_reference_configured():
    room = Bathroom(Tuning(), Config(has_reference=False))
    room.reference(45)
    room.humidity(60)
    room.play(10, 60)
    room.play(10, ramp(60, 0.4))

    assert room.actions() == []


# -- becoming a shower run ----------------------------------------------------------


def test_a_humid_run_whose_peak_climbs_by_the_rise_to_shower_becomes_a_shower_run():
    room = humid_day(Tuning(rise_to_shower=5))
    room.play(5, ramp(60, 0.4))
    room.play(5, ramp(62, 0.4))
    assert room.status.value == "humid"
    start = room.status.attributes["start_humidity"]

    room.play(30, ramp(room.status.attributes["peak_humidity"], 0.4, top=75))

    became_shower = first_time(room, lambda s: s.value == "shower")
    humidity_then = dict(room.statuses)[became_shower].attributes["peak_humidity"]
    assert humidity_then == pytest.approx(start + 5, abs=0.25)
    assert room.status.value == "shower"
    assert room.status.attributes["shower_run"] is True
    assert room.status.attributes["reason"] == "above_reference"
    assert len(room.times_of(FanOn)) == 1
    assert room.times_of(FanOff) == []


def test_a_humid_run_that_climbs_less_than_the_rise_to_shower_stays_humid():
    room = humid_day(Tuning(rise_to_shower=5, give_up_after=60))
    room.play(10, ramp(60, 0.4, top=64))

    assert room.status.value == "humid"


def test_a_fast_rise_during_a_humid_run_makes_it_a_shower_run():
    # Rise to shower out of reach, so only the fast rise can promote the run.
    room = humid_run(Tuning(rise_to_shower=20, hard_limit=95, give_up_after=60))
    room.play(5, 63)
    assert room.status.value == "humid"

    room.play(3, ramp(63, 2, top=69))  # 2 %/min: a fast rise, but only 6% up
    room.play(2, 69)

    assert room.status.value == "shower"
    assert room.status.attributes["shower_run"] is True
    assert room.status.attributes["reason"] == "above_reference"
    assert len(room.times_of(FanOn)) == 1
    assert room.times_of(FanOff) == []


def test_the_hard_limit_during_a_humid_run_makes_it_a_shower_run():
    room = humid_run(Tuning(rise_to_shower=20, hard_limit=64, give_up_after=60))
    room.play(5, 63)
    assert room.status.value == "humid"

    room.humidity(64.5)  # above the hard limit, far too slowly for a fast rise
    room.play(1.5, 64.5)
    assert room.status.value == "humid", "promoted before two minutes above the limit"
    room.play(1, 64.5)

    assert room.status.value == "shower"
    assert room.status.attributes["shower_run"] is True
    assert len(room.times_of(FanOn)) == 1
    assert room.times_of(FanOff) == []


def test_a_humid_run_started_above_the_hard_limit_from_an_earlier_stretch_becomes_a_shower_run():
    tuning = Tuning(hard_limit=62, rise_to_shower=20, give_up_after=60, alert_after_shower=100)
    room = humid_day(tuning, humidity=63)  # above the hard limit: a shower run starts
    assert room.status.value == "shower"
    room.press_stop()  # ended, still above the hard limit
    room.play(5, 63)
    assert room.status.value == "idle"

    room.play(10, ramp(63, 0.4, top=66))  # above the bedroom and rising: a humid run
    started = first_time(room, lambda s: s.value == "humid")
    room.play(5, 66)

    became_shower = next(t for t, s in room.statuses if t > started and s.value == "shower")
    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "above_reference"
    assert became_shower - started == pytest.approx(2, abs=0.5)


# -- ending: not helping --------------------------------------------------------------


def humid_run(tuning=None, reference=45):
    """A humid run that levels off at 63%, well short of a shower."""
    room = humid_day(tuning, reference)
    room.play(10, ramp(60, 0.4, top=63))
    assert room.status.value == "humid", "no humid run started"
    return room


def test_a_humid_run_that_has_barely_dropped_after_give_up_after_ends_quietly():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2))
    on = room.times_of(FanOn)[0]
    room.play(30, 63)

    assert room.times_of(FanOff) == [pytest.approx(on + 20, abs=0.5)]
    assert room.actions() == [FanOn(), FanOff()]
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == (
        "Off: not helping, humidity down less than 2% after 20 min"
    )


def test_a_small_rise_after_a_dip_does_not_make_a_humid_run_a_shower_run():
    room = humid_run(Tuning(give_up_after=100, alert_after_shower=100))
    decision = room.status.attributes["last_decision"]
    room.play(10, ramp(63, -0.3))  # down to 60
    room.play(9, ramp(60, 0.3))  # and up 2.7%, which in a shower run is a second shower

    assert room.status.value == "humid"
    assert room.status.attributes["peak_humidity"] == 63
    assert room.status.attributes["last_decision"] == decision


def test_a_humid_run_that_drops_by_the_must_drop_by_keeps_going():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2))
    start = room.status.attributes["start_humidity"]
    room.play(40, lambda t: max(63 - t, start - 3))  # 3% below its start, 18% above the bedroom

    assert room.times_of(FanOff) == []
    assert room.status.value == "humid"


def test_a_shower_run_is_never_not_helping():
    room = humid_day(Tuning(give_up_after=20, hard_limit=95))
    room.play(13, ramp(60, 2, top=85))  # a fast rise: a shower run
    room.play(30, 84)  # barely dropped, but a shower

    assert room.status.value == "shower"
    assert room.times_of(FanOff) == []


def test_not_helping_waits_for_the_minimum_run_time():
    room = humid_run(Tuning(give_up_after=5, minimum_run_time=15, alert_after_shower=45))
    on = room.times_of(FanOn)[0]
    room.play(30, 63)

    assert room.times_of(FanOff) == [pytest.approx(on + 15, abs=0.5)]
    assert room.status.attributes["last_decision"].startswith("Off: not helping")


# -- ending: alert after the shower, with no shower -------------------------------------


def test_a_humid_run_reaching_alert_after_the_shower_from_its_start_ends_with_no_alert():
    tuning = Tuning(give_up_after=100, alert_after_shower=30)
    room = humid_run(tuning)
    on = room.times_of(FanOn)[0]
    start = room.status.attributes["start_humidity"]
    room.play(60, lambda t: max(63 - t, start - 3))  # helping, but never clear

    assert room.times_of(FanOff) == [pytest.approx(on + 30, abs=0.5)]
    assert room.actions() == [FanOn(), FanOff()]  # no alert
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == "Off: no shower and not clear after 30 min"


def test_the_no_shower_end_waits_for_the_minimum_run_time():
    room = humid_run(Tuning(give_up_after=100, alert_after_shower=5, minimum_run_time=15))
    on = room.times_of(FanOn)[0]
    start = room.status.attributes["start_humidity"]
    room.play(30, lambda t: max(63 - t, start - 3))  # helping, but never clear

    assert room.times_of(FanOff) == [pytest.approx(on + 15, abs=0.5)]
    assert room.status.attributes["last_decision"] == "Off: no shower and not clear after 5 min"


def test_the_overall_cap_does_not_wait_for_the_minimum_run_time():
    room = humid_run(Tuning(never_run_longer_than=5, minimum_run_time=15, give_up_after=100))
    on = room.times_of(FanOn)[0]
    room.play(30, 63)

    assert room.times_of(FanOff) == [pytest.approx(on + 5, abs=0.5)]


# -- ends by ---------------------------------------------------------------------------


def test_a_humid_run_not_helping_ends_by_give_up_after():
    room = humid_run(Tuning(give_up_after=20, alert_after_shower=45))
    attributes = room.status.attributes

    assert attributes["ends_by"] == attributes["started_at"] + timedelta(minutes=20)

    room.press_extend()
    assert room.status.attributes["ends_by"] == attributes["started_at"] + timedelta(minutes=35)


def test_a_helping_humid_run_ends_by_alert_after_the_shower_from_its_start():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2, alert_after_shower=45))
    start = room.status.attributes["start_humidity"]
    room.play(25, lambda t: max(63 - t, start - 3))  # helping, past give up after
    started_at = room.status.attributes["started_at"]

    assert room.status.attributes["ends_by"] == started_at + timedelta(minutes=45)

    room.press_extend()
    assert room.status.attributes["ends_by"] == started_at + timedelta(minutes=60)


def test_a_humid_run_ends_by_the_overall_cap_when_that_comes_first():
    room = humid_run(Tuning(give_up_after=100, alert_after_shower=120, never_run_longer_than=60))
    attributes = room.status.attributes

    assert attributes["ends_by"] == attributes["fan_on_at"] + timedelta(minutes=60)


def test_a_humid_run_ends_by_no_earlier_than_the_minimum_run_time():
    room = humid_run(Tuning(give_up_after=5, alert_after_shower=8, minimum_run_time=15))
    attributes = room.status.attributes

    assert attributes["ends_by"] == attributes["started_at"] + timedelta(minutes=15)


# -- reference paused ---------------------------------------------------------------------


def test_while_a_pause_entity_is_on_above_the_reference_starts_nothing():
    room = humid_day()
    room.pause("fan.window_fan", True)
    room.play(15, ramp(60, 0.4, top=65))

    assert room.actions() == []
    assert room.status.attributes["reference_paused"] is True


def test_the_reference_is_paused_while_any_pause_entity_is_on():
    room = humid_day()
    assert room.status.attributes["reference_paused"] is False

    room.pause("fan.window_fan", True)
    room.pause("binary_sensor.window", True)
    room.pause("fan.window_fan", False)
    room.play(15, ramp(60, 0.4, top=65))
    assert room.actions() == []
    assert room.status.attributes["reference_paused"] is True

    room.pause("binary_sensor.window", False)
    assert room.status.attributes["reference_paused"] is False
    room.play(10, ramp(65, 0.4))
    assert room.times_of(FanOn), "the reference did not count again"
    assert room.status.attributes["reason"] == "above_reference"


def test_the_status_names_the_pause_entities_that_are_on():
    config = Config(
        has_reference=True,
        pause_names={"fan.window_fan": "Window fan", "binary_sensor.window": "Window"},
    )
    room = Bathroom(None, config)
    room.reference(45)
    room.humidity(60)
    assert room.status.attributes["reference_paused_by"] == []

    room.pause("fan.window_fan", True)
    room.pause("binary_sensor.window", True)
    assert room.status.attributes["reference_paused_by"] == ["Window fan", "Window"]

    room.pause("fan.window_fan", False)
    assert room.status.attributes["reference_paused_by"] == ["Window"]


def test_a_pause_entity_with_no_name_is_named_by_its_entity_id():
    room = humid_day()
    room.pause("fan.window_fan", True)

    assert room.status.attributes["reference_paused_by"] == ["fan.window_fan"]


def test_a_fast_rise_still_starts_a_shower_run_while_the_reference_is_paused():
    room = humid_day()
    room.pause("fan.window_fan", True)
    room.play(10, ramp(60, 2, top=85))

    assert len(room.times_of(FanOn)) == 1
    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "fast_rise"


def test_the_hard_limit_still_starts_a_shower_run_while_the_reference_is_paused():
    room = humid_day(Tuning(fast_rise_rate=5, hard_limit=80), humidity=79)
    room.pause("fan.window_fan", True)
    room.play(5, 81)

    assert len(room.times_of(FanOn)) == 1
    assert room.status.attributes["reason"] == "hard_limit"


def test_while_paused_back_to_the_reference_does_not_end_a_run():
    room = humid_day(Tuning(drop_from_peak=30), reference=55)
    room.play(13, ramp(60, 2, top=85))
    room.pause("fan.window_fan", True)
    room.play(40, lambda t: max(85 - t, 59))  # within 5% of the bedroom

    assert room.times_of(FanOff) == []
    assert room.status.attributes["stop_target"] is None

    room.pause("fan.window_fan", False)
    room.play(1, 59)
    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"] == "Off: back within 5% of the bedroom"


def test_while_paused_settled_ignores_the_reference():
    room = humid_day(reference=55)
    room.play(13, ramp(60, 2, top=85))
    room.play(40, lambda t: max(85 - t, 72))  # 17% above the bedroom: not settled
    assert room.times_of(FanOff) == []

    room.pause("fan.window_fan", True)
    room.play(5, 72)
    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"].startswith("Off: settled at 72%")


def test_pausing_the_reference_during_a_shower_run_leaves_no_stop_target_until_it_settles():
    room = humid_day(reference=55)
    room.play(13, ramp(60, 2, top=85))
    assert room.status.value == "shower"
    assert room.status.attributes["stop_target"] == 60

    room.pause("fan.window_fan", True)
    paused_at = len(room.statuses) - 1
    room.play(40, lambda t: max(85 - t, 72))

    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"].startswith("Off: settled at 72%")
    targets = [status.attributes["stop_target"] for _, status in room.statuses[paused_at:]]
    assert set(targets) == {None}


def test_the_stop_target_returns_when_the_reference_is_unpaused_during_a_run():
    room = humid_day(reference=55)
    room.play(13, ramp(60, 2, top=85))
    room.pause("fan.window_fan", True)
    room.play(5, 85)
    assert room.status.attributes["stop_target"] is None

    room.pause("fan.window_fan", False)
    assert room.status.value == "shower"
    assert room.status.attributes["stop_target"] == 60


# -- reference unavailable ----------------------------------------------------------------


def test_an_unavailable_reference_starts_no_humid_run_until_it_returns():
    room = humid_day()
    room.reference(None)
    room.play(15, ramp(60, 0.3, top=64))
    assert room.actions() == []

    room.reference(45)
    room.play(10, ramp(64, 0.4))
    assert len(room.times_of(FanOn)) == 1
    assert room.status.attributes["reason"] == "above_reference"


def test_while_the_reference_is_unavailable_the_peak_and_settled_decide_alone():
    room = humid_day(Tuning(drop_from_peak=30), reference=55)
    room.play(13, ramp(60, 2, top=85))
    room.reference(None)
    room.play(40, lambda t: max(85 - t, 59))  # would be back to the reference

    assert room.times_of(FanOff) == []
    assert room.status.attributes["reference_humidity"] is None
    assert room.status.attributes["stop_target"] is None

    room.reference(55)  # back: checked again at the next evaluation
    room.tick()
    assert len(room.times_of(FanOff)) == 1
