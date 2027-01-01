"""Not clearing, its alert and extra run time, and the overall cap, through the step only."""

from datetime import timedelta

import pytest

from custom_components.meihumiditycontrol.core import (
    Alert,
    Config,
    ExtendPressed,
    FanOff,
    FanOn,
    StopPressed,
    Tuning,
)

from driver import T0, Bathroom, ramp


def settled_room(tuning=None, humidity=60):
    room = Bathroom(tuning)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


def shower_then_plateau(room, peak=85, plateau=82):
    """A shower up to `peak`, then the room stuck at `plateau` (not settled)."""
    room.play(13, ramp(60, 2, top=peak))
    room.humidity(plateau)
    return room.minutes  # the shower ended here: 2% or more below the peak


def alerts(room):
    return [(t, a) for t, a in room.log if isinstance(a, Alert)]


# -- not clearing -------------------------------------------------------------


def test_a_shower_run_not_clear_after_alert_after_the_shower_goes_not_clearing_and_alerts():
    room = settled_room(Tuning(alert_after_shower=45))
    ended = shower_then_plateau(room)
    room.play(44, 82)
    assert alerts(room) == []
    assert room.status.value == "shower"

    room.play(2, 82)

    [(t, alert)] = alerts(room)
    assert t == pytest.approx(ended + 45, abs=0.5)
    assert alert.humidity == 82
    assert alert.minutes_since_shower_ended == pytest.approx(45, abs=0.5)
    assert room.status.value == "not_clearing"
    assert room.status.attributes["alert_sent"] is True
    assert not room.times_of(FanOff)


def test_a_not_clearing_run_with_a_live_reference_keeps_its_stop_target():
    room = Bathroom(config=Config(has_reference=True, reference_name="the bedroom"))
    room.reference(55)
    room.humidity(60)
    room.play(10, 60)
    shower_then_plateau(room)
    room.play(46, 82)

    assert room.status.value == "not_clearing"
    assert room.status.attributes["stop_target"] == 60


def test_the_alert_clock_waits_for_the_shower_to_end():
    room = settled_room(Tuning(alert_after_shower=45))
    room.play(13, ramp(60, 2, top=85))
    room.play(60, 85)  # the shower is still running: never 2% below the peak

    assert alerts(room) == []
    assert room.status.value == "shower"


def test_after_the_alert_the_fan_gets_the_extra_run_time_then_turns_off():
    room = settled_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    shower_then_plateau(room)
    room.play(46, 82)
    [(alerted, alert)] = alerts(room)
    assert alert.minutes_more == 60

    room.play(70, 82)

    assert room.times_of(FanOff) == [pytest.approx(alerted + 60, abs=0.5)]
    assert room.status.value == "idle"
    assert len(alerts(room)) == 1


def test_the_end_of_the_extra_run_time_waits_for_the_minimum_run_time():
    tuning = Tuning(
        alert_after_shower=1, extra_run_time_after_alert=1, minimum_run_time=30, hard_limit=95
    )
    room = settled_room(tuning)
    room.play(13, ramp(60, 2, top=85))
    on = room.times_of(FanOn)[0]
    room.humidity(82)
    room.play(40, 82)

    assert len(alerts(room)) == 1
    assert room.times_of(FanOff) == [pytest.approx(on + 30, abs=0.5)]


def test_clearing_during_the_extra_run_time_ends_the_run_early():
    room = settled_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    shower_then_plateau(room)
    room.play(46, 82)
    [(alerted, _)] = alerts(room)

    room.play(20, lambda t: max(82 - t, 72))  # falls to 72, then settles

    [off] = room.times_of(FanOff)
    assert alerted < off < alerted + 20
    assert room.status.value == "idle"


def test_a_second_shower_restarts_the_alert_clock():
    room = settled_room(Tuning(alert_after_shower=45))
    shower_then_plateau(room)
    room.play(30, 82)
    room.play(3, ramp(82, 2, top=87))  # a new peak: a second shower
    room.humidity(84)
    second_ended = room.minutes
    room.play(44, 84)
    assert alerts(room) == []

    room.play(2, 84)

    [(t, alert)] = alerts(room)
    assert t == pytest.approx(second_ended + 45, abs=0.5)
    assert alert.minutes_since_shower_ended == pytest.approx(45, abs=0.5)


def test_the_alert_counts_from_the_end_of_a_second_shower_below_the_first_ones_peak():
    room = settled_room(Tuning(alert_after_shower=45))
    shower_then_plateau(room, peak=85, plateau=81)
    room.play(30, 81)
    room.play(3, ramp(81, 1))  # up to 84: a second shower
    room.humidity(82)
    second_ended = room.minutes
    room.play(44, 82)
    assert alerts(room) == []

    room.play(2, 82)

    [(t, alert)] = alerts(room)
    assert t == pytest.approx(second_ended + 45, abs=0.5)
    assert alert.minutes_since_shower_ended == pytest.approx(45, abs=0.5)


def test_a_second_shower_after_the_alert_makes_it_a_normal_shower_run_again():
    room = settled_room(Tuning(alert_after_shower=45, extra_run_time_after_alert=60))
    shower_then_plateau(room, peak=85, plateau=81)
    room.play(50, 81)
    [(first, _)] = alerts(room)
    assert room.status.value == "not_clearing"

    room.play(3, ramp(81, 1))  # up to 84: a second shower, below the first one's peak
    assert room.status.value == "shower"
    assert room.status.attributes["alert_sent"] is False
    assert room.status.attributes["not_clearing_at"] is None

    room.humidity(81.5)
    second_ended = room.minutes
    room.play(100, 81.5)
    assert room.minutes > first + 60  # past the end of the first alert's extra run time

    [_, (second, alert)] = alerts(room)
    assert second == pytest.approx(second_ended + 45, abs=0.5)
    assert alert.minutes_since_shower_ended == pytest.approx(45, abs=0.5)
    assert room.times_of(FanOff) == []

    room.play(10, 81.5)
    assert room.times_of(FanOff) == [pytest.approx(second + 60, abs=0.5)]
    [entry] = room.status.attributes["run_log"]
    assert entry["peak"] == 85
    assert entry["not_clearing_at"] == T0 + timedelta(minutes=second)


def test_a_run_that_clears_after_a_second_shower_is_not_logged_as_not_clearing():
    room = settled_room(Tuning(alert_after_shower=45))
    shower_then_plateau(room, peak=85, plateau=81)
    room.play(50, 81)
    assert len(alerts(room)) == 1
    room.play(3, ramp(81, 1))  # a second shower
    room.play(12, ramp(84, -1))
    room.play(15, 72)

    [entry] = room.status.attributes["run_log"]
    assert entry["end_reason"] == "settled"
    assert entry["not_clearing_at"] is None


# -- the overall cap ----------------------------------------------------------


def test_a_shower_left_running_hits_the_overall_cap_with_exactly_one_alert():
    room = settled_room(Tuning(never_run_longer_than=180))
    room.play(13, ramp(60, 2, top=85))
    [fan_on] = room.times_of(FanOn)
    room.play(200, 85)  # the water never stops: the shower never ends

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 180, abs=0.5)]
    [(t, alert)] = alerts(room)
    assert t == pytest.approx(fan_on + 180, abs=0.5)
    assert alert.humidity == 85
    assert alert.minutes_since_shower_ended is None
    assert alert.minutes_more == 0
    assert room.status.value == "idle"


def test_the_overall_cap_ends_the_extra_run_time_without_a_second_alert():
    room = settled_room(
        Tuning(alert_after_shower=45, extra_run_time_after_alert=200, never_run_longer_than=180)
    )
    room.play(13, ramp(60, 2, top=85))
    [fan_on] = room.times_of(FanOn)
    room.humidity(82)
    room.play(200, 82)

    [(alerted, alert)] = alerts(room)
    assert alert.minutes_more == pytest.approx(fan_on + 180 - alerted, abs=0.5)
    assert room.times_of(FanOff) == [pytest.approx(fan_on + 180, abs=0.5)]


def test_a_second_shower_does_not_move_the_overall_cap():
    room = settled_room(Tuning(never_run_longer_than=60))
    shower_then_plateau(room, peak=85, plateau=81)
    [fan_on] = room.times_of(FanOn)
    room.play(20, 81)
    room.play(3, ramp(81, 1))  # a second shower
    assert room.status.attributes["peak_humidity"] == 84
    room.play(60, 84)

    assert room.times_of(FanOff) == [pytest.approx(fan_on + 60, abs=0.5)]


def test_extend_presses_still_count_after_a_second_shower():
    room = settled_room(Tuning(alert_after_shower=45, never_run_longer_than=180))
    shower_then_plateau(room, peak=85, plateau=81)
    room.press_extend()
    room.play(20, 81)
    room.play(3, ramp(81, 1))  # a second shower
    room.humidity(82)

    attributes = room.status.attributes
    assert attributes["alert_due_at"] == room.now + timedelta(minutes=45 + 15)
    assert attributes["ends_by"] == attributes["fan_on_at"] + timedelta(minutes=180 + 15)


# -- attributes ---------------------------------------------------------------


def test_status_shows_the_alert_clock_the_end_and_the_alert_state():
    room = settled_room(
        Tuning(alert_after_shower=45, extra_run_time_after_alert=60, never_run_longer_than=180)
    )
    assert room.status.attributes["alert_due_at"] is None
    assert room.status.attributes["ends_by"] is None
    assert room.status.attributes["alert_sent"] is False
    assert room.status.attributes["shower_run"] is False

    room.play(13, ramp(60, 2, top=85))
    fan_on = room.now - timedelta(minutes=room.minutes - room.times_of(FanOn)[0])
    attributes = room.status.attributes
    assert attributes["shower_run"] is True
    assert attributes["alert_sent"] is False
    assert attributes["alert_due_at"] is None  # the shower hasn't ended yet
    assert attributes["ends_by"] == fan_on + timedelta(minutes=180)

    room.humidity(82)
    ended = room.now
    assert room.status.attributes["alert_due_at"] == ended + timedelta(minutes=45)
    assert room.status.attributes["ends_by"] == fan_on + timedelta(minutes=180)

    room.play(46, 82)
    alerted = room.now - timedelta(minutes=room.minutes - alerts(room)[0][0])
    attributes = room.status.attributes
    assert attributes["alert_sent"] is True
    assert attributes["alert_due_at"] is None
    assert attributes["ends_by"] == alerted + timedelta(minutes=60)


# -- replies to the alert -----------------------------------------------------


def alerted_room():
    """A shower run that has just sent its not-clearing alert."""
    room = settled_room(Tuning(alert_after_shower=45))
    shower_then_plateau(room)
    room.play(46, 82)
    [(_, alert)] = alerts(room)
    return room, alert


def test_turn_off_on_the_alert_stops_the_run_it_was_sent_for():
    room, alert = alerted_room()

    actions = room.send(StopPressed(run_id=alert.run_id))

    assert actions == [FanOff()]
    assert room.status.value == "idle"


def test_keep_going_on_the_alert_extends_the_run_it_was_sent_for():
    room, alert = alerted_room()
    ends_by = room.status.attributes["ends_by"]

    room.send(ExtendPressed(run_id=alert.run_id))

    assert room.status.attributes["ends_by"] == ends_by + timedelta(minutes=15)


def test_a_reply_after_its_run_ended_does_nothing():
    room, alert = alerted_room()
    room.press_stop()
    room.fan_echo()
    room.play(10, 60)
    room.press_run()  # a new run, so the reply's run is not the current one
    room.fan_echo()
    log_before = list(room.log)

    stop = room.send(StopPressed(run_id=alert.run_id))
    extend = room.send(ExtendPressed(run_id=alert.run_id))

    assert stop == [] and extend == []
    assert room.log == log_before
    assert room.status.value == "manual"
    assert room.status.attributes["last_decision"] == "On: Run pressed"


def test_a_reply_while_idle_does_nothing():
    room, alert = alerted_room()
    room.press_stop()

    assert room.send(StopPressed(run_id=alert.run_id)) == []
    assert room.status.value == "idle"


def test_each_run_gets_its_own_identity_and_keeps_it_through_a_restart():
    room, alert = alerted_room()
    room.restart()

    assert room.send(ExtendPressed(run_id=alert.run_id)) == []
    assert room.status.attributes["last_decision"] == "Extended by 15 min"

    room.press_stop()
    room.fan_echo()
    room.play(10, 60)
    shower_then_plateau(room)
    room.play(46, 82)
    [_, (_, second)] = alerts(room)
    assert second.run_id != alert.run_id


def test_a_new_run_after_the_saved_state_is_lost_never_takes_an_old_runs_identity():
    room, alert = alerted_room()
    room.press_stop()
    room.fan_echo()
    room.restart(saved=False)  # nothing saved, or a saved state that can't be read
    room.humidity(60)
    room.play(10, 60)
    shower_then_plateau(room)
    room.play(46, 82)
    [_, (_, second)] = alerts(room)

    assert second.run_id != alert.run_id
    assert room.send(StopPressed(run_id=alert.run_id)) == []
    assert room.status.value == "not_clearing"
