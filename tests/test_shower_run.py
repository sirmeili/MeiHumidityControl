"""A shower run from start to finish, through the step interface only."""

from datetime import timedelta

import pytest

from custom_components.meihumiditycontrol.core import Alert, Config, FanOff, FanOn, Tuning

from driver import T0, Bathroom, ramp


def settled_room(tuning=None, config=None, humidity=60):
    room = Bathroom(tuning, config)
    room.humidity(humidity)
    room.play(10, humidity)
    return room


def first_time(room, predicate):
    return next(t for t, status in room.statuses if predicate(status))


def second_shower_noticed(room):
    return first_time(
        room, lambda s: (s.attributes["last_decision"] or "").startswith("Another shower")
    )


# -- starting -------------------------------------------------------------------


def test_a_fast_rise_for_a_minute_starts_a_shower_run():
    room = settled_room()
    room.play(10, ramp(60, 2, top=90))

    assert room.times_of(FanOn), "fan never turned on"
    rising_from = first_time(room, lambda s: s.rate is not None and s.rate > 0.8)
    assert room.times_of(FanOn)[0] - rising_from == pytest.approx(1, abs=0.5)
    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "fast_rise"


def test_a_rise_slower_than_the_fast_rise_rate_starts_nothing():
    room = settled_room(Tuning(fast_rise_rate=0.8, hard_limit=95))
    room.play(20, ramp(60, 0.6))

    assert room.actions() == []
    assert room.status.value == "idle"


def test_a_brief_burst_of_fast_rise_starts_nothing():
    room = settled_room(Tuning(fast_rise_rate=0.8, hard_limit=95))
    # Climbs 6% in 1.5 minutes, then falls back to 62%: the rate is above 0.8
    # for under a minute.
    room.play(10, lambda t: {0.5: 62, 1.0: 64, 1.5: 66}.get(t, 62))

    above = [t for t, s in room.statuses if s.rate is not None and s.rate > 0.8]
    assert above and max(above) - min(above) < 1
    assert room.actions() == []


def test_humidity_above_the_hard_limit_for_two_minutes_starts_a_shower_run():
    room = settled_room(Tuning(fast_rise_rate=5, hard_limit=80), humidity=79)
    room.humidity(81)
    crossed = room.minutes
    room.play(3, 81)

    assert room.times_of(FanOn) == [pytest.approx(crossed + 2, abs=0.5)]
    assert room.status.value == "shower"
    assert room.status.attributes["reason"] == "hard_limit"


def test_dipping_below_the_hard_limit_restarts_its_two_minutes():
    room = settled_room(Tuning(fast_rise_rate=5, hard_limit=80), humidity=79)
    room.play(1.5, 81)
    room.play(0.5, 79.5)
    room.play(1.5, 81)

    assert room.actions() == []


def test_staying_above_the_hard_limit_after_a_run_ends_does_not_start_another():
    room = settled_room(Tuning(fast_rise_rate=5, hard_limit=80), humidity=79)
    room.play(5, ramp(79, 1, top=92))
    room.play(30, lambda t: max(92 - t, 84))
    assert room.times_of(FanOff), "the run never ended"

    room.play(30, 84)
    assert len(room.times_of(FanOn)) == 1


def test_a_later_shower_starts_a_new_run():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.play(40, lambda t: max(85 - t, 62))
    room.play(10, 62)
    assert len(room.times_of(FanOff)) == 1

    room.play(13, ramp(62, 2, top=85))
    assert len(room.times_of(FanOn)) == 2
    assert room.status.value == "shower"


# -- peak and shower ended --------------------------------------------------------


def test_peak_and_shower_ended_are_tracked():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    assert room.status.attributes["start_humidity"] < 70
    assert room.status.attributes["peak_humidity"] == 85
    assert room.status.attributes["shower_ended_at"] is None

    room.play(1, 84)  # 1% below the peak: still showering
    assert room.status.attributes["shower_ended_at"] is None

    room.play(1, 83)  # 2% below the peak: the shower has ended
    ended = room.status.attributes["shower_ended_at"]
    assert ended == room.now - timedelta(seconds=30)

    room.play(1, 82)  # stays fixed at the first moment
    assert room.status.attributes["shower_ended_at"] == ended


def test_a_new_peak_clears_shower_ended():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.play(2, 82)
    assert room.status.attributes["shower_ended_at"] is not None

    room.play(3, ramp(82, 2, top=87))  # a second shower
    assert room.status.attributes["peak_humidity"] == 87
    assert room.status.attributes["shower_ended_at"] is None
    assert room.status.value == "shower"


# -- ending: settled ----------------------------------------------------------------


def shower_then_fall(room, low):
    """A shower to 85%, then a fall to `low` at 1 %/min, then flat."""
    room.play(13, ramp(60, 2, top=85))
    room.play(40, lambda t: max(85 - t, low))


def test_a_settled_room_ends_the_run():
    room = settled_room()
    shower_then_fall(room, 72)

    assert room.status.value == "idle"
    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"] == "Off: settled at 72%, 13% below the peak"


def test_settled_must_hold_for_settled_for():
    def off_after_flat(settled_for):
        room = settled_room(Tuning(settled_for=settled_for))
        room.play(13, ramp(60, 2, top=85))
        room.play(13, lambda t: max(85 - t, 72))
        flat_from = room.minutes
        room.play(30, 72)
        return room.times_of(FanOff)[0] - flat_from

    assert off_after_flat(8) - off_after_flat(3) == pytest.approx(5, abs=0.5)


def test_a_plateau_near_the_peak_is_not_settled():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.play(30, 82)  # only 3% below the peak, flat

    assert room.times_of(FanOff) == []
    assert room.status.value == "shower"


def test_a_room_still_falling_is_not_settled():
    room = settled_room(Tuning(settled_rate=0.15, hard_limit=95))
    room.play(13, ramp(60, 2, top=85))
    room.play(40, ramp(85, -0.5))  # falling faster than the settled rate

    assert room.times_of(FanOff) == []


def test_a_room_rising_again_is_not_settled():
    room = settled_room(Tuning(fast_rise_rate=0.8, hard_limit=95))
    room.play(13, ramp(60, 2, top=85))
    room.play(9.5, ramp(85, -2))  # falls fast to 66
    room.play(20, ramp(66, 0.4))  # then creeps back up, still well below the peak

    assert room.times_of(FanOff) == []


def test_a_room_rising_slowly_is_not_settled_until_it_stops():
    config = Config(has_reference=True)
    room = settled_room(config=config)
    room.reference(55)
    room.pause("switch.whole_house_fan", True)  # no reference check on settled
    room.play(13, ramp(60, 2, top=85))
    room.play(6.5, ramp(85, -2))  # falls fast to 72
    # To 74.2: at least 6% below the peak throughout, and too small a rise since the
    # shower ended to be a second shower (#42).
    room.play(15, ramp(72, 0.15))

    assert room.times_of(FanOff) == []
    assert room.status.value == "shower"

    room.play(15, 74.2)  # stops rising: now it settles
    assert len(room.times_of(FanOff)) == 1
    assert room.status.attributes["last_decision"] == "Off: settled at 74.2%, 10.8% below the peak"


# Two showers back to back in the master bath (issue #41): (minutes from the start of
# the first shower, humidity). The second starts at +37.7 with the fan still running,
# so the humidity climbs slowly, and peaks at +56.6.
TWO_SHOWERS = [
    (0.0, 63.5), (0.2, 64.8), (0.3, 67.4), (0.5, 70.2), (0.7, 71.2), (0.8, 72.7), (1.0, 73.8),
    (1.2, 74.8), (1.4, 76.0), (1.6, 77.1), (2.1, 78.2), (2.7, 79.4), (3.4, 80.4), (4.1, 81.4),
    (5.0, 82.5), (8.0, 83.5), (12.0, 84.5), (16.3, 83.5), (31.6, 82.5), (32.1, 81.5),
    (32.8, 80.5), (33.1, 78.5), (33.2, 77.4), (33.5, 76.2), (34.7, 75.1), (35.9, 74.1),
    (37.7, 75.7), (38.1, 76.8), (41.8, 75.7), (42.4, 74.2), (43.2, 75.5), (44.3, 76.5),
    (45.5, 77.5), (52.1, 78.5), (53.2, 79.5), (55.9, 80.6), (56.6, 81.6), (59.1, 80.6),
    (62.2, 79.5), (63.2, 78.3), (64.2, 79.3), (65.9, 78.2), (66.7, 77.1), (68.2, 76.1),
    (68.9, 75.1), (71.5, 74.1), (72.9, 73.1), (75.8, 71.7), (76.2, 70.7), (77.5, 69.7),
    (79.0, 68.6), (84.0, 67.6), (92.5, 66.6),
]
TWO_SHOWERS_REFERENCE = [
    (-8.2, 57.0), (15.6, 58.0), (17.1, 59.0), (19.2, 60.0), (22.5, 61.0), (29.4, 62.0),
    (37.5, 61.0), (41.9, 60.0), (67.2, 59.0), (73.5, 58.0), (78.6, 57.0), (81.9, 56.0),
    (86.3, 55.0), (92.5, 54.0),
]


def two_showers():
    """Play the two showers; returns the room and the start of the first, in minutes
    since T0."""
    room = Bathroom(config=Config(has_reference=True))
    start = 15
    events = [(t, room.humidity, v) for t, v in TWO_SHOWERS]
    events += [(t, room.reference, v) for t, v in TWO_SHOWERS_REFERENCE]
    events += [(14.2, lambda on: room.pause("switch.whole_house_fan", on), True)]
    events += [(i / 2, lambda _: room.tick(), None) for i in range(-2 * start, 2 * 100)]

    room.humidity(61.6)
    for t, send, value in sorted(events, key=lambda e: e[0]):
        room.wait((start + t - room.minutes) * 60)
        send(value)
    return room, start


def test_a_slow_second_shower_does_not_end_the_run():
    room, start = two_showers()

    assert [t - start for t in room.times_of(FanOn)] == [pytest.approx(1.4, abs=0.5)]
    assert [t - start for t in room.times_of(FanOff)] == [pytest.approx(89, abs=1)]
    assert room.status.attributes["last_decision"].startswith("Off: settled at")


def test_a_second_shower_that_stays_below_the_first_ones_peak_is_noticed():
    room, start = two_showers()

    noticed = second_shower_noticed(room)
    assert noticed - start == pytest.approx(38, abs=0.5)
    during = [(t - start, s) for t, s in room.statuses if noticed <= t < start + 88]
    assert during[0][1].attributes["last_decision"] == (
        "Another shower: humidity up 2.7% since 74.1%"
    )
    assert during[0][1].attributes["peak_humidity"] == 76.8
    assert during[0][1].attributes["shower_ended_at"] is None
    assert during[-1][1].attributes["peak_humidity"] == 81.6
    assert {s.value for _, s in during} == {"shower"}
    assert len({s.attributes["started_at"] for _, s in during}) == 1  # the same run

    assert [t - start for t in room.times_of(FanOff)] == [pytest.approx(89, abs=1)]
    assert room.times_of(Alert) == []


def test_the_run_log_gives_the_highest_peak_of_a_run_with_two_showers():
    room, _ = two_showers()

    [entry] = room.status.attributes["run_log"]
    assert entry["peak"] == 84.5  # the first shower's; the second only reached 81.6%
    assert entry["not_clearing_at"] is None


def test_a_second_shower_restarts_the_minimum_run_time():
    room = settled_room(Tuning(minimum_run_time=30))
    room.play(13, ramp(60, 2, top=85))
    room.play(7.5, ramp(85, -2))  # falls to 70
    room.play(4, ramp(70, 2))  # a second shower, up to 78
    noticed = second_shower_noticed(room)
    room.play(5, ramp(78, -2))  # falls to 68, and settles well within 30 min
    room.play(40, 68)

    assert room.times_of(FanOff) == [pytest.approx(noticed + 30, abs=0.5)]


def test_humidity_wobbling_after_a_shower_is_not_a_second_shower():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.humidity(82)
    ended = room.status.attributes["shower_ended_at"]
    room.play(30, lambda t: 81 if t % 4 < 2 else 83)  # 82 give or take 1

    assert room.status.value == "shower"
    assert room.status.attributes["shower_ended_at"] == ended
    assert room.status.attributes["peak_humidity"] == 85


@pytest.mark.parametrize(
    ("low", "risen_to", "peak"),
    [
        (78, 80.4, 85),
        (78, 80.5, 80.5),
        (61.6, 64.1, 64.1),  # a hair under 2.5 in floating point
    ],
)
def test_a_second_shower_is_a_rise_of_2_5_percent(low, risen_to, peak):
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    room.play((85 - low) / 2, ramp(85, -2))
    room.humidity(low)
    room.humidity(risen_to)

    assert room.status.attributes["peak_humidity"] == peak


def test_each_further_shower_in_a_run_is_noticed():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))
    started = room.status.attributes["started_at"]
    room.play(3, ramp(85, -2))  # 79
    room.play(3, ramp(79, 1))  # 82: a second shower
    assert room.status.attributes["peak_humidity"] == 82
    room.play(3, ramp(82, -2))  # 76, below the first low point
    assert room.status.attributes["peak_humidity"] == 82
    room.play(3, ramp(76, 1))  # 79: a third

    assert room.status.attributes["peak_humidity"] == 79
    assert room.status.attributes["last_decision"] == (
        "Another shower: humidity up 2.5% since 76%"
    )
    assert room.status.attributes["started_at"] == started
    assert room.times_of(FanOff) == []


def test_settled_does_not_end_the_run_before_the_minimum_run_time():
    tuning = Tuning(minimum_run_time=30, fast_rise_rate=5, hard_limit=80)
    room = settled_room(tuning, humidity=79)
    room.humidity(81)
    room.play(2, 81)
    assert room.times_of(FanOn)
    on = room.times_of(FanOn)[0]
    room.play(1, ramp(81, 2, top=83))
    room.play(40, lambda t: max(83 - t, 72))  # settled at 72 well before 30 min

    assert room.times_of(FanOff)[0] - on == pytest.approx(30, abs=0.5)


def test_with_a_reference_settled_needs_the_room_within_above_reference_to_start():
    config = Config(has_reference=True)
    room = settled_room(config=config)
    room.reference(55)
    shower_then_fall(room, 72)  # 13% below the peak, but 17% above the reference

    assert room.times_of(FanOff) == []

    room.reference(63)  # now within 10% of the reference
    room.play(5, 72)
    assert len(room.times_of(FanOff)) == 1


# -- ending: back to the reference ------------------------------------------------------


def test_back_to_the_reference_ends_the_run():
    config = Config(has_reference=True, reference_name="the bedroom")
    room = settled_room(Tuning(drop_from_peak=30), config)
    room.reference(55)
    room.play(13, ramp(60, 2, top=85))
    room.play(40, lambda t: max(85 - t, 59))

    assert len(room.times_of(FanOff)) == 1
    assert room.status.value == "idle"
    assert room.status.attributes["last_decision"] == "Off: back within 5% of the bedroom"


def test_back_to_the_reference_waits_until_the_room_stops_rising():
    config = Config(has_reference=True)
    room = Bathroom(Tuning(fast_rise_rate=5, hard_limit=58, minimum_run_time=0), config)
    room.reference(40)
    room.humidity(60)
    room.play(10, ramp(60, 0.5))  # the hard limit starts a run; still climbing
    assert room.times_of(FanOn)

    room.reference(63)  # the room is now within 5% of the reference, but rising
    room.play(5, ramp(65, 0.5))
    assert room.times_of(FanOff) == []

    room.play(10, 67.5)  # levels off
    assert len(room.times_of(FanOff)) == 1


def test_back_to_the_reference_needs_a_reference():
    room = settled_room(Tuning(drop_from_peak=30))  # no reference configured
    room.reference(55)
    room.play(13, ramp(60, 2, top=85))
    room.play(40, lambda t: max(85 - t, 59))

    assert room.times_of(FanOff) == []


def test_back_to_the_reference_does_not_end_the_run_before_the_minimum_run_time():
    config = Config(has_reference=True)
    tuning = Tuning(minimum_run_time=25, fast_rise_rate=5, hard_limit=62)
    room = settled_room(tuning, config)
    room.reference(55)
    room.play(3, 63)
    on = room.times_of(FanOn)[0]
    room.play(40, lambda t: max(63 - t, 58))

    assert room.times_of(FanOff)[0] - on == pytest.approx(25, abs=0.5)


# -- tuning --------------------------------------------------------------------------------


def test_a_tuning_change_applies_at_the_next_evaluation_without_ending_the_run():
    room = settled_room(Tuning(minimum_run_time=60))
    shower_then_fall(room, 72)
    assert room.times_of(FanOff) == []
    assert room.status.value == "shower"

    room.tuning = Tuning(minimum_run_time=10)
    room.tick()
    assert room.times_of(FanOff) == [room.minutes]


# -- status --------------------------------------------------------------------------------


def test_status_while_idle():
    room = settled_room()

    assert room.status.value == "idle"
    attrs = room.status.attributes
    assert attrs["reason"] is None
    assert attrs["started_at"] is None
    assert attrs["peak_humidity"] is None
    assert attrs["updated_at"] == room.now


def test_status_during_a_shower_run():
    config = Config(has_reference=True)
    room = settled_room(Tuning(fast_rise_rate=5, hard_limit=80), config, humidity=79)
    room.reference(55)
    room.humidity(81)
    room.play(2, 81)
    on = room.times_of(FanOn)[0]

    attrs = room.status.attributes
    assert room.status.value == "shower"
    assert attrs["reason"] == "hard_limit"
    assert attrs["started_at"] == T0 + timedelta(minutes=on)
    assert attrs["start_humidity"] == 81
    assert attrs["peak_humidity"] == 81
    assert attrs["shower_ended_at"] is None
    assert attrs["reference_humidity"] == 55
    assert attrs["stop_target"] == 60  # within 5% of the reference
    assert attrs["last_decision"] == "On: humidity 81% is above the 80% limit"
    assert attrs["updated_at"] == room.now


def test_the_status_carries_the_current_humidity():
    room = settled_room(humidity=62)
    assert room.status.attributes["humidity"] == 62

    room.humidity(64)
    assert room.status.attributes["humidity"] == 64

    room.humidity(None)
    assert room.status.attributes["humidity"] is None


def test_without_a_reference_there_is_no_stop_target():
    room = settled_room()
    room.play(13, ramp(60, 2, top=85))

    assert room.status.value == "shower"
    assert room.status.attributes["stop_target"] is None
    assert room.status.attributes["reference_humidity"] is None
    assert room.status.attributes["last_decision"].startswith("On: humidity rising")
