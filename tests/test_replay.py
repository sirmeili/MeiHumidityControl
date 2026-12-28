"""Replay acceptance: the recorded master bath showers in the spec's test plan.

Each test replays one window of tests/fixtures/master_bath_2026-12-17_to_2026-12-27.csv
through the decision core with the default tuning (see replay.py) and checks the
spec's expected result, then that the outcome is no worse than the blueprint's.

The blueprint's results come from docs/reference/blueprint_replay.py run over
the same fixture and windows, with ALERT_AFTER_MIN 45 (the script's other
inputs as written, including the blueprint's 1.0 %/min rise rate):

    Dec 27 12:00-16:00   12:13 on, 13:01 off clear; 13:05 on, shower over 13:48,
                         alert 14:33, 15:31 off clear
    Dec 24 17:30-13:35   10:04 on, alert 11:15, 12:05 off clear; 13:00 on, still on
    Dec 24 07:30-08:45   07:45 on, 08:06 off clear
    Dec 22 21:30-22:30   21:39 on (above the reference), 22:27 off clear
    Dec 20 19:20-21:20   20:24 on, still on at 21:20
    Dec 18 10:45-12:00   11:01 on (hard limit), still on at 12:00
"""

from datetime import timedelta

import pytest

from replay import at, replay, summary


def minutes(delta: timedelta) -> float:
    return delta.total_seconds() / 60


@pytest.mark.xfail(
    strict=True,
    reason=(
        "Spec conflict (see the #10 report): with the spec's 5-minute least-squares rate and "
        "settled rate 0.15 %/min, run 1 is not settled before the second shower starts "
        "(13:02), so the two showers share one run and the overall cap ends it at 15:12."
    ),
)
def test_dec_27_two_showers_alert_counted_from_the_shower_end():
    result = replay("2026-12-27 12:00", "2026-12-27 16:00")
    runs = result.runs
    msg = summary(result)

    assert len(runs) == 2, msg
    first, second = runs
    # Run 1 off about 13:01, before the second shower starts.
    assert abs(minutes(first.off - at("2026-12-27 13:01"))) <= 3, msg
    assert first.alerts == [], msg
    # Run 2: shower ended about 13:48, alert 45 min after it, off when clear about 15:31.
    assert abs(minutes(second.shower_ended - at("2026-12-27 13:48"))) <= 2, msg
    assert len(second.alerts) == 1, msg
    assert minutes(second.alerts[0] - second.shower_ended) == pytest.approx(45, abs=1), msg
    assert abs(minutes(second.off - at("2026-12-27 15:31"))) <= 5, msg
    assert "settled" in second.off_decision or "back within" in second.off_decision, msg


def test_dec_24_to_25_windows_open_no_runs_without_a_shower():
    result = replay("2026-12-24 17:30", "2026-12-25 13:35")
    msg = summary(result)

    # The recorded fan came on at these times with no shower (open windows,
    # the window fan); no run may be on then.
    for quiet in ("2026-12-25 04:16", "2026-12-25 05:11", "2026-12-25 12:21"):
        assert result.run_at(at(quiet) + timedelta(minutes=1)) is None, f"{quiet}\n{msg}"

    # The two showers each get a run, starting no later than the blueprint's.
    starts = [r.on for r in result.runs]
    for shower, blueprint_on in (
        ("2026-12-25 10:04", "2026-12-25 10:04"),
        ("2026-12-25 12:59", "2026-12-25 13:00"),
    ):
        assert any(
            abs(minutes(s - at(shower))) <= 2 and s <= at(blueprint_on) + timedelta(seconds=59)
            for s in starts
        ), f"{shower}\n{msg}"

    # Difference from the blueprint: the window opens at 17:30 in the middle of
    # a shower (humidity 84% at 17:26). The core sees the room above the hard
    # limit and runs the fan for it; the blueprint replay starts its triggers
    # disarmed, so it never sees that shower. That run must still be a shower
    # run that ends by itself, before the night.
    evening = result.run_at(at("2026-12-24 17:35"))
    assert evening is not None and evening.reason == "hard_limit", msg
    assert evening.off is not None and evening.off < at("2026-12-24 19:30"), msg
    assert len(result.runs) == 3, msg


def test_dec_24_morning_back_to_the_reference():
    result = replay("2026-12-24 07:30", "2026-12-24 08:45")
    msg = summary(result)
    shower_starts = at("2026-12-24 07:43:31")  # first reading of the climb

    assert len(result.runs) == 1, msg
    run = result.runs[0]
    assert minutes(run.on - shower_starts) <= 4, msg
    assert abs(minutes(run.off - at("2026-12-24 08:06"))) <= 2, msg
    assert run.off_decision == "Off: back within 5% of the bedroom", msg
    assert run.alerts == [], msg


def test_dec_22_slow_shower_is_caught():
    result = replay("2026-12-22 21:30", "2026-12-22 22:30")
    msg = summary(result)

    assert result.runs, msg
    run = result.runs[0]
    assert run.on <= at("2026-12-22 21:46"), msg
    # The blueprint turned on at 21:39 and off at 22:27, with no alert.
    assert run.on <= at("2026-12-22 21:40") + timedelta(seconds=59), msg
    assert run.alerts == [], msg
    assert run.off is not None and run.off <= at("2026-12-22 22:30"), msg
    # Difference from the blueprint: the core's run starts on "above the
    # reference" with humidity already at 77.5% and peaks at 81.8%, under the
    # 5% rise to shower, so it stays a humid run and ends quietly after 45 min
    # (22:25, humidity 65.5%). The blueprint's run started at 75%, became a
    # shower run, and ended settled at 22:27 at the same 65.5%. The fan's on
    # and off times are within two minutes of each other and neither alerts.
    assert abs(minutes(run.off - at("2026-12-22 22:27"))) <= 5, msg


def test_dec_20_fan_stays_on_through_the_plateau():
    result = replay("2026-12-20 19:20", "2026-12-20 21:20")
    msg = summary(result)

    # The second shower climbs to 85.1% at 20:35 and holds at 84-85% until
    # 21:11. The fan must be on throughout, within one run.
    plateau = [at("2026-12-20 20:26") + timedelta(minutes=m) for m in range(0, 46)]
    runs = {id(result.run_at(t)) for t in plateau}
    assert None not in [result.run_at(t) for t in plateau], msg
    assert len(runs) == 1, msg
    # No worse than the blueprint, which came on at 20:24 and missed the first shower.
    assert result.runs[0].on <= at("2026-12-20 20:24"), msg
    assert all(r.alerts == [] for r in result.runs), msg


def test_dec_18_clean_single_shower():
    result = replay("2026-12-18 10:45", "2026-12-18 12:00")
    msg = summary(result)
    shower_starts = at("2026-12-18 10:53:24")  # first reading of the climb

    assert len(result.runs) == 1, msg
    run = result.runs[0]
    assert minutes(run.on - shower_starts) <= 2, msg
    # Off once settled. The blueprint came on at 11:01 and was still on at 12:00.
    assert run.off is not None, msg
    assert run.off_decision.startswith("Off: settled"), msg
    assert run.alerts == [], msg


def test_rate_tracks_the_recorded_derivative_helper():
    # The core's rate mirrors the Home Assistant Derivative helper the blueprint
    # used (5-minute window, %/min, 1-minute max sub-interval, 2 decimals). Fed
    # the recorded bath humidity, it must match what that helper recorded.
    result = replay("2026-12-17 04:20", "2026-12-27 23:59", probe_rate=True)
    known = [(t, recorded, ours) for t, recorded, ours in result.rates if ours is not None]
    off = [(t, recorded, ours) for t, recorded, ours in known if abs(recorded - ours) > 0.01]

    assert len(known) >= 0.99 * len(result.rates)
    assert len(off) <= 0.01 * len(known), off[:20]
