"""Restarts, reloads, setting changes and sensor outages, through the step only.

A restart saves the state as the controller would store it (JSON), then continues
from it in a fresh step.
"""

from datetime import datetime, timedelta, timezone

import pytest

from custom_components.meihumiditycontrol.core import (
    Alert,
    Config,
    FanOff,
    FanOn,
    Started,
    Tuning,
    TuningChanged,
    dump_state,
    load_state,
    step,
)

from driver import T0, Bathroom, ramp

BEDROOM = Config(has_reference=True, reference_name="the bedroom")
RUN_ATTRIBUTES = (
    "reason",
    "started_at",
    "fan_on_at",
    "shower_ended_at",
    "alert_due_at",
    "ends_by",
    "start_humidity",
    "peak_humidity",
    "alert_sent",
    "shower_run",
)


def dry_room(tuning=None, config=None, humidity=60):
    room = Bathroom(tuning, config)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


def alerts(room):
    return [a for a in room.actions() if isinstance(a, Alert)]


def run_attributes(room):
    return {k: room.status.attributes[k] for k in RUN_ATTRIBUTES}


# -- restarts -----------------------------------------------------------------------


def test_a_restart_mid_run_resumes_it_with_its_start_peak_and_shower_ended():
    room = dry_room(Tuning(alert_after_shower=45))
    room.play(15, ramp(60, 2, top=85))  # a shower up to 85%
    room.play(10, 82)  # the shower has ended
    before = run_attributes(room)
    assert before["shower_ended_at"] is not None

    actions = room.restart(down_for=1)
    room.humidity(82)
    room.play(1, 82)

    assert actions == []  # the fan is still on
    assert room.status.value == "shower"
    assert run_attributes(room) == before
    assert len(room.times_of(FanOn)) == 1


def test_a_restart_after_the_alert_keeps_the_alert_and_its_extra_run_time():
    room = dry_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    room.play(15, ramp(60, 2, top=85))
    room.play(50, 82)  # not clearing: the alert goes out
    assert len(alerts(room)) == 1
    alerted = room.log[-1][0]
    before = run_attributes(room)

    room.restart(down_for=5)
    room.humidity(82)
    room.play(70, 82)

    assert len(alerts(room)) == 1  # no second alert after the restart
    assert room.times_of(FanOff) == [pytest.approx(alerted + 60, abs=0.5)]
    assert room.statuses[-1][1].value == "idle"
    assert before["alert_sent"] is True


def test_a_second_shower_is_noticed_across_a_restart_after_the_low_point():
    room = dry_room()
    room.play(13, ramp(60, 2, top=85))
    room.play(5, ramp(85, -2))  # the low point: 75
    room.play(1, ramp(75, 1))  # already rising again: 76

    room.restart(down_for=1)
    room.humidity(77.6)

    assert room.status.attributes["last_decision"] == (
        "Another shower: humidity up 2.6% since 75%"
    )
    assert room.status.attributes["peak_humidity"] == 77.6


def test_a_restart_after_a_second_shower_keeps_the_minimum_run_time_and_the_highest_peak():
    room = dry_room(Tuning(minimum_run_time=30))
    room.play(13, ramp(60, 2, top=85))
    room.play(7.5, ramp(85, -2))  # 70
    room.play(1.5, ramp(70, 2))  # 73: a second shower
    noticed = room.minutes
    assert room.status.attributes["peak_humidity"] == 73

    room.restart(down_for=1)
    room.play(5, ramp(73, -2))  # 63
    room.play(40, 63)

    [entry] = room.status.attributes["run_log"]
    off = (entry["end"] - T0).total_seconds() / 60
    assert off == pytest.approx(noticed + 30, abs=1)
    assert entry["peak"] == 85


def test_a_run_saved_before_second_showers_were_noticed_resumes():
    room = dry_room()
    room.play(13, ramp(60, 2, top=85))
    room.humidity(82)
    before = run_attributes(room)
    saved = dump_state(room.state)
    for name in ("lowest_humidity", "highest_humidity", "minimum_counts_from"):
        del saved["state"]["run"][name]

    room.state = load_state(saved)
    room.send(Started(fan_on=True))
    assert run_attributes(room) == before

    room.humidity(82)
    room.humidity(84.6)  # the low point is tracked from here on
    assert room.status.attributes["peak_humidity"] == 84.6
    room.press_stop()
    [entry] = room.status.attributes["run_log"]
    assert entry["peak"] == 85


def test_a_restart_with_the_fan_on_and_nothing_saved_starts_a_restart_manual_run():
    room = dry_room(Tuning(manual_run_time=20))
    room.fan_on = True  # someone turned it on while the helper was down

    actions = room.restart(saved=False)
    started = room.minutes
    room.humidity(60)
    room.play(25, 60)

    assert actions == []
    assert room.times_of(FanOff) == [pytest.approx(started + 20, abs=0.5)]


def test_the_restart_manual_run_says_why_it_started():
    room = dry_room()
    room.fan_on = True

    room.restart(saved=False)

    assert room.status.value == "manual"
    assert room.status.attributes["reason"] == "restart"
    assert room.status.attributes["fan_on_at"] == room.now


def test_a_restart_with_the_fan_off_and_nothing_saved_is_idle():
    room = dry_room()

    actions = room.restart(saved=False)
    room.humidity(60)
    room.play(30, 60)

    assert actions == []
    assert room.status.value == "idle"
    assert room.actions() == []


def test_a_resumed_run_turns_the_fan_back_on_if_it_was_found_off():
    room = dry_room()
    room.play(15, ramp(60, 2, top=85))
    room.fan_on = False  # e.g. the settings change swapped in a fan that is off

    actions = room.restart()

    assert actions == [FanOn()]
    assert room.status.value == "shower"


def test_a_resumed_run_turns_the_fan_on_once_an_unavailable_fan_returns():
    room = dry_room()
    room.play(15, ramp(60, 2, top=85))
    room.fan_on = None  # the fan is not back yet

    room.restart()
    actions = room.fan_returned(on=False)

    assert actions == [FanOn()]
    assert room.status.value == "shower"


def test_hands_off_is_remembered_across_a_restart():
    room = dry_room()
    room.automatic_control(False)
    room.fan_turned_on()

    actions = room.restart()
    room.humidity(60)
    room.play(30, ramp(60, 2, top=85))

    assert actions == []
    assert room.status.value == "hands_off"
    assert room.actions() == []


def test_pause_entities_are_sent_again_after_a_restart_not_remembered():
    # Configure may have taken a pause entity out while it was on: after Started
    # only the pause entities the controller sends again count.
    room = dry_room(config=BEDROOM)
    room.reference(50)
    room.pause("switch.window_fan", True)
    room.pause("binary_sensor.bath_window", True)
    assert room.status.attributes["reference_paused"] is True

    room.restart()
    room.pause("binary_sensor.bath_window", False)

    assert room.status.attributes["reference_paused"] is False


# -- start-up ---------------------------------------------------------------------


def manual_run_up_while_down(room):
    """A manual run whose time ran out while Home Assistant was down."""
    room.press_run()
    room.play(5, 60)
    room.restart(down_for=30)


def test_after_start_up_no_decision_is_made_until_the_humidity_sensor_has_a_value():
    room = dry_room(Tuning(manual_run_time=20))
    manual_run_up_while_down(room)

    room.ticks(1.5)
    assert room.times_of(FanOff) == []
    assert room.status.value == "manual"

    room.humidity(85)  # the room is humid now: the manual run converts

    assert room.times_of(FanOff) == []
    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "rise_to_shower"  # 25% above its lowest


def test_after_two_minutes_with_no_humidity_value_the_start_up_wait_ends():
    room = dry_room(Tuning(manual_run_time=20))
    manual_run_up_while_down(room)
    back = room.minutes

    room.ticks(3)

    assert room.times_of(FanOff) == [pytest.approx(back + 2, abs=0.5)]
    assert room.status.value == "idle"


# -- humidity sensor unavailable --------------------------------------------------


def test_the_status_says_the_humidity_sensor_is_available():
    room = dry_room()

    assert room.status.attributes["humidity_available"] is True


def test_an_unavailable_humidity_sensor_starts_no_run():
    room = dry_room()
    room.play(1.5, 85)  # above the hard limit, not yet for 2 minutes

    room.humidity(None)
    room.ticks(10)

    assert room.actions() == []
    assert room.status.value == "idle"
    assert room.status.attributes["humidity_available"] is False


def test_a_run_keeps_the_fan_on_while_the_humidity_sensor_is_gone_and_ends_at_the_cap():
    room = dry_room(Tuning(never_run_longer_than=180))
    room.play(15, ramp(60, 2, top=85))
    fan_on = room.times_of(FanOn)[0]

    room.humidity(None)
    room.ticks(150)
    assert room.status.value == "shower"  # keeps its value
    assert room.status.attributes["humidity_available"] is False
    assert room.status.attributes["peak_humidity"] == 85
    assert room.times_of(FanOff) == []

    room.ticks(30)

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 180, abs=0.5)]
    assert len(alerts(room)) == 1  # a shower run, not alerted yet
    assert alerts(room)[0].humidity is None  # not known
    assert room.status.value == "idle"


def test_a_humid_run_ends_at_the_cap_with_no_alert_while_the_humidity_sensor_is_gone():
    room = dry_room(Tuning(never_run_longer_than=60), BEDROOM)
    room.reference(50)
    room.play(10, ramp(60, 0.5, top=64))  # a humid run: more than 10% above the bedroom
    assert room.status.value == "humid"
    fan_on = room.times_of(FanOn)[0]

    room.humidity(None)
    room.ticks(60)

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 60, abs=0.5)]
    assert alerts(room) == []


def test_the_run_carries_on_when_the_humidity_sensor_returns():
    room = dry_room(Tuning(minimum_run_time=10, settled_for=3, drop_from_peak=5))
    room.play(15, ramp(60, 2, top=85))
    room.humidity(None)
    room.ticks(10)

    room.play(20, 78)  # back: 7% below the peak and flat

    assert room.status.attributes["humidity_available"] is True
    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"].startswith("Off: settled at 78%")


def test_a_manual_run_still_times_out_while_the_humidity_sensor_is_gone():
    room = dry_room(Tuning(manual_run_time=20))
    room.fan_turned_on()
    started = room.minutes

    room.humidity(None)
    room.ticks(25)

    assert room.times_of(FanOff) == [pytest.approx(started + 20, abs=0.5)]
    assert room.status.attributes["last_decision"] == "Off: manual run time of 20 min is up"


def test_a_manual_run_time_out_while_the_humidity_sensor_is_gone_waits_for_the_minimum_run_time():
    room = dry_room(Tuning(manual_run_time=5, minimum_run_time=15))
    room.fan_turned_on()
    started = room.minutes

    room.humidity(None)
    room.ticks(25)

    assert room.times_of(FanOff) == [pytest.approx(started + 15, abs=0.5)]


def test_the_extra_run_time_after_the_alert_still_ends_the_run_while_the_humidity_sensor_is_gone():
    room = dry_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    room.play(15, ramp(60, 2, top=85))
    room.play(50, 82)  # not clearing: the alert goes out
    [alerted] = [t for t, a in room.log if isinstance(a, Alert)]

    room.humidity(None)
    room.ticks(70)

    assert room.times_of(FanOff) == [pytest.approx(alerted + 60, abs=0.5)]
    assert len(alerts(room)) == 1
    assert room.status.attributes["last_decision"] == (
        "Off: 60 min of extra run time are up, the humidity sensor is unavailable"
    )


def test_a_manual_run_ends_at_the_overall_cap():
    room = dry_room(Tuning(manual_run_time=200, never_run_longer_than=180))
    room.press_run()
    started = room.minutes

    room.play(190, 60)

    assert room.times_of(FanOff) == [pytest.approx(started + 180, abs=0.5)]
    assert alerts(room) == []
    assert room.status.attributes["last_decision"] == "Off: on for 180 min, the longest allowed"


def test_a_manual_run_ends_at_the_overall_cap_while_the_humidity_sensor_is_gone():
    room = dry_room(Tuning(manual_run_time=200, never_run_longer_than=180))
    room.press_run()
    started = room.minutes

    room.humidity(None)
    room.ticks(190)

    assert room.times_of(FanOff) == [pytest.approx(started + 180, abs=0.5)]
    assert alerts(room) == []


# A shower run saved by version 2 (the rate window saved with it): the shower ended,
# Extend pressed once.
SAVED_BY_VERSION_2 = {
    "version": 2,
    "state": {
        "window": {
            "humidity": 82,
            "held": None,
            "segments": [[1797589320.0, 1797589350.0, 2.0], [1797589350.0, 1797589500.0, -1.2]],
            "last_reading": [1797589500.0, 82],
            "derivative": -0.39999999999999997,
            "recalc_at": 1797589680.0,
            "first_at": 1797588000.0,
            "samples": 81,
            "now": 1797589620.0,
        },
        "reference": None,
        "paused_by": [],
        "fast_rise": {"since": None, "fired": False},
        "hard_limit": {"since": 1797589230.0, "fired": True},
        "above_reference": {"since": None, "fired": False},
        "run": {
            "reason": "fast_rise",
            "started_at": 1797588810.0,
            "fan_on_at": 1797588810.0,
            "start_humidity": 67.0,
            "peak_humidity": 85.0,
            "shower_ended_at": 1797589500.0,
            "settled_since": None,
            "shower_run": True,
            "alert_sent_at": None,
            "manual": False,
            "extra_manual": 0,
            "extra_give_up": 0,
            "extra_no_shower": 0,
            "extra_alert": 900,
            "extra_after_alert": 0,
            "extra_cap": 900,
            "run_id": 1,
        },
        "last_decision": "Extended by 15 min",
        "automatic": True,
        "started_at": None,
        "fan_available": True,
        "owed": None,
        "runs": 1,
        "fan_on": None,
    },
}


def test_a_run_saved_by_the_previous_version_resumes():
    now = datetime(2026, 12, 18, 10, 30, tzinfo=timezone.utc)

    _, actions, status = step(
        load_state(SAVED_BY_VERSION_2), Started(fan_on=True), now, Tuning(), Config()
    )

    assert actions == []
    assert status.value == "shower"
    assert status.attributes["reason"] == "fast_rise"
    assert status.attributes["started_at"] == datetime(
        2026, 12, 18, 10, 13, 30, tzinfo=timezone.utc
    )
    assert status.attributes["peak_humidity"] == 85
    # Extend's 15 min are kept on the alert clock and the overall cap.
    assert status.attributes["alert_due_at"] == datetime(2026, 12, 18, 11, 25, tzinfo=timezone.utc)
    assert status.attributes["ends_by"] == datetime(2026, 12, 18, 13, 28, 30, tzinfo=timezone.utc)


# -- tuning changes ---------------------------------------------------------------


def test_a_tuning_change_mid_run_applies_at_once_and_the_run_continues():
    room = dry_room(Tuning(alert_after_shower=45))
    room.play(15, ramp(60, 2, top=85))
    room.play(10, 82)  # the shower ended
    before = run_attributes(room)
    ended = before["shower_ended_at"]

    room.tuning = Tuning(alert_after_shower=60)
    actions = room.send(TuningChanged())

    assert actions == []
    assert room.status.value == "shower"
    assert room.status.attributes["started_at"] == before["started_at"]
    assert room.status.attributes["alert_due_at"] == ended + timedelta(minutes=60)


def test_a_tuning_change_can_end_the_run_at_the_next_evaluation():
    room = dry_room(Tuning(never_run_longer_than=180))
    room.play(15, ramp(60, 2, top=85))
    room.play(30, 85)

    room.tuning = Tuning(never_run_longer_than=30)
    actions = room.send(TuningChanged())

    assert FanOff() in actions
    assert room.status.attributes["last_decision"] == "Off: on for 30 min, the longest allowed"


# -- fan unavailable ----------------------------------------------------------------


def test_a_turn_on_due_while_the_fan_is_unavailable_is_sent_again_when_it_returns():
    room = dry_room()
    room.fan_unavailable()
    room.play(5, ramp(60, 2, top=85))
    assert room.actions() == [FanOn()]

    actions = room.fan_returned(on=False)

    assert actions == [FanOn()]
    assert room.status.value == "shower"


def test_a_turn_off_due_while_the_fan_is_unavailable_is_sent_again_when_it_returns():
    room = dry_room()
    room.play(5, ramp(60, 2, top=85))
    room.fan_unavailable()
    room.press_stop()

    actions = room.fan_returned(on=True)

    assert actions == [FanOff()]
    assert room.status.value == "idle"


def test_a_fan_returning_on_mid_run_is_not_a_manual_run():
    room = dry_room()
    room.play(5, ramp(60, 2, top=85))
    room.fan_unavailable()

    actions = room.fan_returned(on=True)

    assert actions == []
    assert room.status.value == "shower"


def test_a_fan_returning_on_while_idle_is_not_a_manual_run():
    room = dry_room()
    room.fan_unavailable()

    room.fan_returned(on=True)

    assert room.status.value == "idle"
    assert room.actions() == []


def test_an_owed_action_is_sent_only_once():
    room = dry_room()
    room.fan_unavailable()
    room.play(5, ramp(60, 2, top=85))
    room.fan_returned(on=False)
    room.fan_echo()  # the fan reports on after the retry

    room.fan_unavailable()
    actions = room.fan_returned(on=True)

    assert actions == []
