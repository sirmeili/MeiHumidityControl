"""Manual runs, conversion, Run / Extend / Stop and hands off, through the step only."""

from datetime import timedelta

import pytest

from custom_components.meihumiditycontrol.core import (
    Alert,
    Config,
    FanChanged,
    FanOff,
    FanOn,
    Tuning,
)

from driver import Bathroom, ramp

BEDROOM = Config(has_reference=True, reference_name="the bedroom")


def dry_room(tuning=None, config=None, humidity=50):
    room = Bathroom(tuning, config)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


# -- starting -------------------------------------------------------------------


def test_a_fan_turned_on_by_hand_starts_a_manual_run():
    room = dry_room()
    actions = room.fan_turned_on()

    assert actions == []  # the fan is already on
    assert room.status.value == "manual"
    assert room.status.attributes["reason"] == "manual"
    assert room.status.attributes["shower_run"] is False
    assert room.status.attributes["fan_on_at"] == room.now


def test_a_manual_run_has_no_stop_target_even_with_a_live_reference():
    room = Bathroom(config=BEDROOM)
    room.reference(45)
    room.humidity(50)
    room.play(10, 50)
    room.fan_turned_on()
    room.play(5, 50)

    assert room.status.value == "manual"
    assert room.status.attributes["reference_humidity"] == 45
    assert room.status.attributes["stop_target"] is None


def test_the_helpers_own_turn_on_never_starts_a_manual_run():
    room = dry_room()
    room.fan_echo()  # the fan was off; the helper switched it off: no run
    room.play(5, ramp(50, 2, top=85))  # a shower: the helper turns the fan on
    assert len(room.times_of(FanOn)) == 1
    room.fan_echo()  # the fan reports on, caused by the helper

    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "fast_rise"


def test_a_helper_turn_on_while_idle_starts_nothing():
    room = dry_room()
    room.send(FanChanged(on=True, by_helper=True))

    assert room.status.value == "idle"
    assert room.actions() == []


# -- ending -----------------------------------------------------------------------


def test_a_manual_run_in_a_dry_room_ends_after_the_manual_run_time():
    room = dry_room(Tuning(manual_run_time=20), BEDROOM)
    room.reference(48)  # the room is back to the reference all along
    started = room.minutes
    room.fan_turned_on()
    room.play(19.5, 50)
    assert room.actions() == []
    assert room.status.value == "manual"

    room.play(1, 50)

    assert room.times_of(FanOff) == [pytest.approx(started + 20, abs=0.5)]
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == "Off: manual run time of 20 min is up"


def test_the_manual_run_time_waits_for_the_minimum_run_time():
    room = dry_room(Tuning(manual_run_time=5, minimum_run_time=15))
    started = room.minutes
    room.press_run()
    assert room.status.attributes["ends_by"] == room.status.attributes["started_at"] + timedelta(
        minutes=15
    )

    room.play(30, 50)

    assert room.times_of(FanOff) == [pytest.approx(started + 15, abs=0.5)]
    assert room.status.attributes["last_decision"] == "Off: manual run time of 5 min is up"


def shower(room):
    """A shower up to 85%, held there (past the hard limit already)."""
    room.play(20, ramp(50, 2, top=85))
    assert room.status.value == "shower"


def test_a_fan_turned_off_by_hand_ends_a_shower_run_with_no_alert():
    room = dry_room()
    shower(room)

    actions = room.fan_turned_off()
    room.play(240, 85)  # still humid: no alert, and the run doesn't come back

    assert actions == []
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == "Off: turned off by hand"
    assert room.times_of(FanOff) == []
    assert [a for a in room.actions() if isinstance(a, Alert)] == []


def test_a_fan_turned_off_by_hand_ends_a_manual_run():
    room = dry_room()
    room.fan_turned_on()

    room.fan_turned_off()
    room.play(30, 50)

    assert room.status.value == "idle"
    assert room.actions() == []


def test_the_helpers_own_turn_off_is_not_a_hand_off():
    room = dry_room()
    shower(room)
    room.send(FanChanged(on=False, by_helper=True))

    assert room.status.value == "shower"


def test_stop_ends_any_run_and_turns_the_fan_off():
    room = dry_room()
    shower(room)

    actions = room.press_stop()
    room.play(240, 85)

    assert actions == [FanOff()]
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == "Off: stopped"
    assert [a for a in room.actions() if isinstance(a, Alert)] == []


def test_stop_ends_a_manual_run():
    room = dry_room()
    room.fan_turned_on()

    assert room.press_stop() == [FanOff()]
    assert room.status.value == "idle"


# -- buttons ------------------------------------------------------------------------


def test_run_starts_a_manual_run_for_the_manual_run_time():
    room = dry_room(Tuning(manual_run_time=15))
    started = room.minutes

    assert room.press_run() == [FanOn()]
    assert room.status.value == "manual"
    assert room.status.attributes["reason"] == "manual"
    room.fan_echo()  # the fan reports on, caused by the helper: still the same run
    room.play(20, 50)

    assert room.times_of(FanOff) == [pytest.approx(started + 15, abs=0.5)]


def test_run_during_a_run_leaves_it_as_it_is():
    room = dry_room()
    shower(room)

    assert room.press_run() == []
    assert room.status.value == "shower"


# -- conversion -----------------------------------------------------------------------


def test_a_manual_run_above_the_hard_limit_when_its_time_is_up_becomes_a_shower_run():
    room = dry_room(Tuning(manual_run_time=20, hard_limit=80), humidity=78)
    room.fan_turned_on()
    fan_on_at = room.now
    room.play(19, 78)
    room.play(1, 82)  # above the limit when the time is up, too briefly to convert before

    assert room.actions() == []  # the fan stays on: no off, no second on
    assert room.status.value == "shower"
    attributes = room.status.attributes
    assert attributes["reason"] == "hard_limit"
    assert attributes["started_at"] == room.now
    assert attributes["fan_on_at"] == fan_on_at
    assert attributes["start_humidity"] == 82
    assert attributes["peak_humidity"] == 82
    assert attributes["last_decision"] == "Manual run time up, humidity 82% is above the 80% limit"


def test_a_manual_run_well_above_the_reference_when_its_time_is_up_becomes_a_humid_run():
    room = dry_room(Tuning(manual_run_time=20, above_reference_to_start=10), BEDROOM, humidity=60)
    room.reference(45)  # 15% above the bedroom, flat
    room.fan_turned_on()
    room.play(20, 60)

    assert room.actions() == []
    assert room.status.value == "humid"
    assert room.status.attributes["reason"] == "above_reference"
    assert room.status.attributes["shower_run"] is False
    assert room.status.attributes["start_humidity"] == 60


def test_a_paused_reference_does_not_make_the_room_humid_at_the_end_of_a_manual_run():
    room = dry_room(Tuning(manual_run_time=20), BEDROOM, humidity=60)
    room.reference(45)
    room.pause("fan.bedroom_window", True)
    room.fan_turned_on()
    room.play(21, 60)

    assert len(room.times_of(FanOff)) == 1
    assert room.status.value == "idle"


def test_a_manual_run_still_rising_fast_when_its_time_is_up_becomes_a_shower_run():
    room = dry_room(Tuning(manual_run_time=20, fast_rise_rate=0.8))
    room.fan_turned_on()
    room.play(17, 50)
    room.play(3, ramp(50, 1.6))  # a shower starting just before the time is up

    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "fast_rise"
    assert room.status.attributes["last_decision"].startswith("Manual run time up, ")
    assert room.actions() == []


def test_the_overall_cap_counts_from_the_fan_on_time_across_a_conversion():
    room = dry_room(Tuning(manual_run_time=20, never_run_longer_than=180, hard_limit=80))
    room.fan_turned_on()
    fan_on = room.minutes
    room.play(5, 50)
    room.play(15, 85)  # converts into a shower run at minute 20
    assert room.status.value == "shower"
    attributes = room.status.attributes
    assert attributes["ends_by"] == attributes["fan_on_at"] + timedelta(minutes=180)

    room.play(170, 85)  # the shower never ends

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 180, abs=0.5)]


# -- extend -------------------------------------------------------------------------


def test_extend_does_nothing_when_idle():
    room = dry_room()

    assert room.press_extend() == []
    assert room.status.value == "idle"
    room.play(30, 50)
    assert room.actions() == []


def test_extend_pushes_back_the_manual_run_time_and_presses_stack():
    room = dry_room(Tuning(manual_run_time=20))
    started = room.minutes
    room.press_run()
    room.play(5, 50)
    room.press_extend()
    room.press_extend()

    assert room.status.attributes["ends_by"] == room.status.attributes["started_at"] + timedelta(
        minutes=50
    )
    room.play(44.5, 50)
    assert room.actions() == [FanOn()]
    room.play(1, 50)
    assert room.times_of(FanOff) == [pytest.approx(started + 50, abs=0.5)]


def humid_run(tuning):
    """A humid run: 15% above the bedroom and rising slowly, levelling off at 63%."""
    room = dry_room(tuning, BEDROOM, humidity=60)
    room.reference(45)
    room.play(10, ramp(60, 0.4, top=63))
    assert room.status.value == "humid", "no humid run started"
    return room


def alerts(room):
    return [(t, a) for t, a in room.log if isinstance(a, Alert)]


def test_extend_pushes_back_give_up_after_in_a_humid_run():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2, alert_after_shower=100))
    on = room.times_of(FanOn)[0]
    room.press_extend()
    room.play(40, 63)  # barely dropped: not helping

    assert room.times_of(FanOff) == [pytest.approx(on + 35, abs=0.5)]


def test_extend_pushes_back_the_alert_clock_in_a_shower_run():
    room = dry_room(Tuning(alert_after_shower=45))
    room.play(13, ramp(60, 2, top=85))
    room.humidity(82)  # the shower ended here
    ended = room.minutes
    room.press_extend()

    attributes = room.status.attributes
    assert attributes["alert_due_at"] == attributes["shower_ended_at"] + timedelta(minutes=60)
    room.play(70, 82)
    assert [t for t, _ in alerts(room)] == [pytest.approx(ended + 60, abs=0.5)]


def test_extend_after_the_alert_pushes_back_the_extra_run_time():
    room = dry_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    room.play(13, ramp(60, 2, top=85))
    room.humidity(82)
    room.play(46, 82)
    assert room.status.value == "not_clearing"
    alerted = alerts(room)[0][0]
    room.press_extend()
    room.press_extend()

    room.play(100, 82)
    assert room.times_of(FanOff) == [pytest.approx(alerted + 90, abs=0.5)]


def test_extend_pushes_back_the_overall_cap():
    room = dry_room(Tuning(never_run_longer_than=180))
    room.play(20, ramp(50, 2, top=85))  # the shower never ends
    on = room.times_of(FanOn)[0]
    room.press_extend()

    room.play(200, 85)
    assert room.times_of(FanOff) == [pytest.approx(on + 195, abs=0.5)]
    assert len(alerts(room)) == 1


def test_extend_in_a_humid_run_past_give_up_after_pushes_back_the_no_shower_end():
    room = humid_run(Tuning(give_up_after=20, must_drop_by=2, alert_after_shower=30))
    on = room.times_of(FanOn)[0]
    room.play(25, lambda t: max(63 - t, 57))  # helping (6% down), never clear
    room.press_extend()

    room.play(30, 57)
    assert room.times_of(FanOff) == [pytest.approx(on + 45, abs=0.5)]


# -- hands off ----------------------------------------------------------------------


def test_automatic_control_off_mid_run_leaves_the_fan_as_it_is_and_shows_hands_off():
    room = dry_room()
    shower(room)

    assert room.automatic_control(False) == []
    room.play(240, 85)

    assert room.actions() == [FanOn()]  # only the shower's turn-on, before hands off
    assert room.status.value == "hands_off"
    assert room.status.attributes["reason"] is None
    assert room.status.attributes["started_at"] is None


def test_hands_off_starts_no_runs():
    room = dry_room()
    room.automatic_control(False)
    room.play(20, ramp(50, 2, top=85))  # a shower
    room.fan_turned_on()
    room.play(60, 85)

    assert room.actions() == []
    assert room.status.value == "hands_off"


def test_run_and_extend_do_nothing_while_hands_off():
    room = dry_room()
    room.automatic_control(False)

    assert room.press_run() == []
    assert room.press_extend() == []
    assert room.status.value == "hands_off"


def test_stop_still_turns_the_fan_off_while_hands_off():
    room = dry_room()
    shower(room)
    room.automatic_control(False)

    assert room.press_stop() == [FanOff()]
    assert room.status.value == "hands_off"


def test_the_status_says_whether_the_fan_is_on():
    room = dry_room()
    room.restart()
    assert room.status.attributes["fan_on"] is False

    room.automatic_control(False)
    room.fan_turned_on()
    assert room.status.attributes["fan_on"] is True

    room.press_stop()
    assert room.status.attributes["fan_on"] is True  # until the fan reports it is off
    room.fan_echo()
    assert room.status.attributes["fan_on"] is False

    room.fan_unavailable()
    assert room.status.attributes["fan_on"] is None
    room.fan_returned(True)
    assert room.status.attributes["fan_on"] is True


def test_the_fan_state_at_start_up_is_in_the_status():
    room = dry_room()
    room.fan_turned_on()
    room.automatic_control(False)
    room.restart()

    assert room.status.value == "hands_off"
    assert room.status.attributes["fan_on"] is True


def test_automatic_control_back_on_with_the_fan_on_starts_a_manual_run():
    room = dry_room(Tuning(manual_run_time=20))
    room.automatic_control(False)
    room.fan_turned_on()
    room.play(30, 50)

    assert room.automatic_control(True) == []
    assert room.status.value == "manual"
    assert room.status.attributes["reason"] == "manual"
    resumed = room.minutes
    room.play(21, 50)
    assert room.times_of(FanOff) == [pytest.approx(resumed + 20, abs=0.5)]


def test_automatic_control_back_on_with_the_fan_off_goes_idle():
    room = dry_room()
    room.automatic_control(False)

    assert room.automatic_control(True) == []
    assert room.status.value == "idle"
    room.play(20, ramp(50, 2, top=85))
    assert len(room.times_of(FanOn)) == 1  # the helper is back in charge
