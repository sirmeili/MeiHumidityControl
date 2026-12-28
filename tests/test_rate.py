"""The humidity rate, observed through the status the step returns."""

import pytest

from custom_components.meihumiditycontrol.core import FanOn, Tuning

from driver import Bathroom, ramp


def test_a_flat_room_reads_zero():
    room = Bathroom()
    room.humidity(55)
    room.play(5, 55)

    assert room.status.rate == 0
    assert room.status.value == "idle"
    assert room.actions() == []


def test_rate_is_unknown_with_fewer_than_three_samples():
    room = Bathroom()
    room.humidity(55)
    room.wait(150)
    room.humidity(56)

    assert room.status.rate is None


def test_rate_is_unknown_with_less_than_two_minutes_covered():
    room = Bathroom()
    room.humidity(55)
    room.play(1.5, ramp(55, 2))

    assert room.status.rate is None


def test_rate_is_known_once_two_minutes_are_covered():
    room = Bathroom()
    room.humidity(55)
    room.play(2, ramp(55, 1))

    # Like the Derivative helper, the part of the 5-minute window not yet
    # covered counts as flat: 2 minutes at 1 %/min reads 0.4.
    assert room.status.rate == pytest.approx(0.4, abs=0.01)


def test_rate_decays_to_zero_once_a_sensor_that_reports_on_change_stops_changing():
    room = Bathroom()
    room.humidity(55)
    room.play(10, 55)
    room.play(6, ramp(55, 0.5, top=58))  # climbs to 58 by minute 6, then no more readings
    assert room.status.rate == pytest.approx(0.5, abs=0.02)

    rates = []
    for _ in range(14):
        room.play(0.5, 58)
        rates.append(room.status.rate)

    assert rates == sorted(rates, reverse=True)
    assert 0 < rates[1] < 0.5
    assert rates[-1] == 0


def test_rate_is_the_slope_over_the_last_five_minutes():
    room = Bathroom()
    room.humidity(55)
    room.play(10, 55)
    # Climbing at 0.5 %/min for 6 minutes: the 5-minute window only sees the climb.
    room.play(6, ramp(55, 0.5))

    assert room.status.rate == pytest.approx(0.5, abs=0.02)


def test_unknown_rate_counts_as_neither_rising_nor_settled():
    # A steep climb with too little data must not start a fast-rise run.
    room = Bathroom(Tuning(hard_limit=95))
    room.humidity(60)
    room.play(1.5, ramp(60, 4))

    assert room.status.rate is None
    assert FanOn() not in room.actions()


def test_a_lone_spike_is_dropped():
    room = Bathroom(Tuning(hard_limit=80, fast_rise_rate=0.8))
    room.humidity(76)
    room.play(5, 76)

    room.wait(10)
    room.humidity(86)  # 10% above its neighbours
    room.wait(20)
    room.tick()
    room.wait(20)
    room.humidity(76)  # back within 60 s
    room.play(5, 76)

    assert room.status.rate == 0
    assert room.status.attributes["peak_humidity"] is None
    assert room.actions() == []


def test_a_reading_that_stays_up_is_not_a_spike():
    room = Bathroom(Tuning(fast_rise_rate=5))
    room.humidity(76)
    room.play(5, 76)

    room.wait(10)
    room.humidity(86)
    room.play(4, 86)

    assert room.status.rate > 0
    assert room.times_of(FanOn)  # the hard limit, 2 minutes after the jump


def test_a_jump_that_returns_after_more_than_60_seconds_is_kept():
    room = Bathroom(Tuning(fast_rise_rate=5))
    room.humidity(76)
    room.play(5, 76)

    room.wait(10)
    room.humidity(86)
    room.play(1.5, 86)
    room.humidity(76)
    room.tick()

    assert room.status.rate > 0
