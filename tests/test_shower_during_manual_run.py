"""A shower during a manual run: the run becomes a shower run at the first sign of it,
without waiting for the manual run time. Through the step only."""

from datetime import datetime, timedelta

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
)

from driver import T0, TICK, Bathroom, ramp

# The guest bath on 2026-12-31 (#53), local times. The first reading of each was
# already in place at that time.
BATHROOM = """
13:40:00 50.5  14:12:06 51.5  14:14:17 52.5  14:18:55 53.5  14:19:55 54.5  14:20:20 55.8
14:20:56 57    14:21:11 58.3  14:21:21 59.7  14:21:51 60.7  14:23:27 62.2  14:23:57 63.2
14:24:18 64.6  14:25:08 63.6  14:25:28 64.8  14:27:19 66.3  14:29:41 67.4  14:31:57 68.5
14:33:58 69.8  14:34:13 70.9  14:34:23 69.9  14:34:54 70.9  14:36:55 72.1  14:39:06 73.1
14:40:12 74.1  14:43:03 75.1  14:45:40 76.1  14:47:56 77.1  14:53:04 78.1  14:55:45 79.1
14:57:21 78    14:58:01 77    14:58:57 76    15:00:08 75    15:00:23 74    15:01:08 72.9
15:01:18 71.9  15:01:38 70.8  15:02:34 69.3  15:04:00 68.3  15:05:00 67.2  15:06:46 66
15:07:17 65    15:08:42 64    15:10:54 63    15:11:44 61.9  15:13:35 60.9  15:15:26 59.8
15:17:42 58.8  15:20:49 57.7  15:27:13 56.7  15:38:29 55.7
"""
REFERENCE = """
13:40:00 50  13:51:26 49  14:19:34 48  14:35:36 47  14:55:45 46  15:31:41 45  15:41:30 44
"""
FAN_TURNED_ON = "14:09:28"


def clock(text: str) -> datetime:
    return datetime.fromisoformat(f"2026-12-31T{text}").replace(tzinfo=T0.tzinfo)


def readings(table: str):
    words = table.split()
    return [(clock(t), float(v)) for t, v in zip(words[::2], words[1::2], strict=True)]


def replay_guest_bath(until: str) -> Bathroom:
    """The recorded readings, each at its own time, with a tick every 30 seconds."""
    room = Bathroom(config=Config(has_reference=True, reference_name="Epic's Bedroom"))
    events = [(t, room.humidity, (v,)) for t, v in readings(BATHROOM)]
    events += [(t, room.reference, (v,)) for t, v in readings(REFERENCE)]
    events.append((clock(FAN_TURNED_ON), room.fan_turned_on, ()))
    tick = clock("13:40:00")
    while tick < clock(until):
        tick += timedelta(seconds=TICK)
        events.append((tick, room.tick, ()))
    for t, send, args in sorted(events, key=lambda e: e[0]):
        if t <= clock(until):
            room.now = t
            send(*args)
    return room


def dry_room(tuning=None, humidity=50, config=None):
    room = Bathroom(tuning, config)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


def test_the_recorded_guest_bath_shower_is_noticed_while_it_is_still_going():
    room = replay_guest_bath("14:21:00")

    assert room.status.value == "shower"
    assert room.actions() == []  # the fan stays on: no off, no second on
    attributes = room.status.attributes
    assert attributes["reason"] == "rise_to_shower"
    assert attributes["started_at"] == clock("14:20:20")
    assert attributes["fan_on_at"] == clock(FAN_TURNED_ON)
    assert attributes["start_humidity"] == 55.8
    assert attributes["last_decision"] == (
        "Shower during manual run: humidity up 5.3% since 50.5%"
    )
    [entry] = attributes["run_log"]
    assert entry["kind"] == "manual"
    assert entry["start"] == clock(FAN_TURNED_ON)
    assert entry["end"] == clock("14:20:20")
    assert entry["peak"] == 55.8
    assert entry["end_reason"] == "became_shower"
    assert entry["decision"] == attributes["last_decision"]


def test_the_recorded_guest_bath_shower_alerts_45_min_after_it_ended():
    room = replay_guest_bath("15:45:00")

    [(minutes, action)] = room.log  # the alert, and the fan never switched
    assert isinstance(action, Alert)
    # The shower ended at 14:58:01.
    assert T0 + timedelta(minutes=minutes) == pytest.approx(
        clock("15:43:01"), abs=timedelta(seconds=TICK)
    )
    assert room.status.value == "not_clearing"
    [manual] = room.status.attributes["run_log"]  # one conversion, straight to shower
    assert manual["end_reason"] == "became_shower"


def test_the_rise_is_measured_from_the_lowest_humidity_of_the_manual_run():
    room = dry_room(humidity=56)
    room.fan_turned_on()
    room.play(5, ramp(56, -1))  # the fan dries the room first: 51
    room.play(8, ramp(51, 0.6))  # a slow climb to 55.8, still below the start
    assert room.status.value == "manual"
    room.play(0.5, 56)

    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "rise_to_shower"
    assert room.status.attributes["last_decision"] == (
        "Shower during manual run: humidity up 5% since 51%"
    )
    assert room.actions() == []


def test_a_manual_run_with_no_start_humidity_measures_the_rise_from_the_first_reading():
    room = Bathroom()
    room.fan_on = True
    room.restart(saved=False)  # the fan is found on, and the sensor has no value yet
    assert room.status.attributes["start_humidity"] is None
    room.ticks(1)
    room.humidity(50)
    room.play(5, 50)
    room.play(9, ramp(50, 0.5))  # 54.5
    assert room.status.value == "manual"
    room.play(1, ramp(54.5, 0.5))

    assert room.status.value == "shower"
    assert room.status.attributes["last_decision"] == (
        "Shower during manual run: humidity up 5% since 50%"
    )


def test_a_restart_between_the_low_point_and_the_rise_keeps_the_low_point():
    room = dry_room(humidity=56)
    room.fan_turned_on()
    room.play(5, ramp(56, -1))  # the low point: 51
    room.play(5, ramp(51, 0.6))  # 54
    room.restart(down_for=1)
    room.humidity(54.6)
    assert room.status.value == "manual"
    room.humidity(56)

    assert room.status.value == "shower"
    assert room.status.attributes["last_decision"] == (
        "Shower during manual run: humidity up 5% since 51%"
    )


def test_a_manual_run_saved_before_the_low_point_was_tracked_resumes():
    room = dry_room(humidity=56)
    room.fan_turned_on()
    started = room.status.attributes["started_at"]
    room.play(5, ramp(56, -1))  # 51
    saved = dump_state(room.state)
    del saved["state"]["run"]["lowest_in_manual_run"]

    room.state = load_state(saved)
    room.send(Started(fan_on=True))
    room.humidity(52)  # the low point is tracked from here on
    room.humidity(56.5)
    assert room.status.value == "manual"
    assert room.status.attributes["started_at"] == started
    assert room.status.attributes["start_humidity"] == 56
    room.humidity(57)

    assert room.status.value == "shower"
    assert room.status.attributes["last_decision"] == (
        "Shower during manual run: humidity up 5% since 52%"
    )


def test_the_overall_cap_still_counts_from_the_fan_on_time_after_an_early_conversion():
    room = dry_room(Tuning(never_run_longer_than=180))
    room.fan_turned_on()
    fan_on = room.minutes
    room.play(5, 50)
    room.play(15, ramp(50, 2, top=75))
    attributes = room.status.attributes
    assert attributes["reason"] == "rise_to_shower"
    assert attributes["started_at"] < attributes["fan_on_at"] + timedelta(minutes=10)
    assert attributes["ends_by"] == attributes["fan_on_at"] + timedelta(minutes=180)
    room.play(170, 75)  # the shower never ends

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 180, abs=0.5)]
    assert room.times_of(FanOn) == []


def test_a_slow_drift_smaller_than_the_rise_to_shower_does_not_convert():
    room = dry_room(Tuning(manual_run_time=20))
    started = room.minutes
    room.fan_turned_on()
    room.play(19.5, ramp(50, 0.24))  # up 4.7%
    assert room.status.value == "manual"
    room.play(1, 54.7)

    assert room.times_of(FanOff) == [pytest.approx(started + 20, abs=0.5)]
    [entry] = room.status.attributes["run_log"]
    assert entry["end_reason"] == "time_up"


# -- the other two signs --------------------------------------------------------------


def test_a_fast_rise_that_began_before_the_manual_run_counts_from_the_runs_start():
    room = dry_room(Tuning(rise_to_shower=20))
    room.play(3, ramp(50, 1.6))  # over the fast-rise rate for less than a minute
    assert room.status.rate > 0.8
    assert room.status.value == "idle"
    room.fan_turned_on()
    room.play(0.5, ramp(54.8, 1.6))
    assert room.status.value == "manual"  # a minute of fast rise, half of it in this run
    room.play(0.5, ramp(55.6, 1.6))

    assert room.status.value == "shower"
    assert room.actions() == []
    attributes = room.status.attributes
    assert attributes["reason"] == "fast_rise"
    assert attributes["started_at"] == attributes["fan_on_at"] + timedelta(minutes=1)
    assert attributes["last_decision"] == (
        f"Shower during manual run: humidity rising {room.status.rate:.1f} %/min"
    )


def test_a_fast_rise_during_a_manual_run_converts_before_the_time_is_up():
    room = dry_room(Tuning(rise_to_shower=20))
    room.fan_turned_on()
    room.play(5, 50)
    room.play(5, ramp(50, 1.5))

    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "fast_rise"
    [entry] = room.status.attributes["run_log"]
    assert entry["end_reason"] == "became_shower"


def test_the_hard_limit_holding_during_a_manual_run_converts_before_the_time_is_up():
    room = dry_room(humidity=78)
    room.fan_turned_on()
    room.play(5, 78)
    room.play(2, 81)
    assert room.status.value == "manual"
    room.play(0.5, 81)

    assert room.status.value == "shower"
    assert room.actions() == []
    attributes = room.status.attributes
    assert attributes["reason"] == "hard_limit"
    assert attributes["last_decision"] == (
        "Shower during manual run: humidity 81% is above the 80% limit"
    )


def test_a_hard_limit_exceeded_before_the_manual_run_counts_from_the_runs_start():
    room = dry_room(humidity=78)
    room.play(1.5, 81)  # not yet long enough to start a run
    room.fan_turned_on()
    room.play(1.5, 81)
    assert room.status.value == "manual"
    room.play(0.5, 81)

    assert room.status.value == "shower"
    attributes = room.status.attributes
    assert attributes["reason"] == "hard_limit"
    assert attributes["started_at"] == attributes["fan_on_at"] + timedelta(minutes=2)


def test_nothing_converts_while_the_humidity_sensor_has_no_value():
    room = dry_room(humidity=78)
    room.fan_turned_on()
    room.play(1, 81)
    room.humidity(None)
    room.ticks(5)  # past the hard limit's 2 minutes, unseen

    assert room.status.value == "manual"
