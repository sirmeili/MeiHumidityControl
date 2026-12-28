"""The decision core's step: saved state + event + time -> state, actions, status."""

from __future__ import annotations

import copy
from dataclasses import dataclass, field
from datetime import datetime

from .model import (
    Alert,
    Config,
    FanOff,
    FanOn,
    HumiditySample,
    PauseChanged,
    ReferenceSample,
    Status,
    Tick,
    Tuning,
)
from .rate import RateWindow

FAST_RISE_FOR = 60  # seconds
HARD_LIMIT_FOR = 120  # seconds
ABOVE_REFERENCE_FOR = 120  # seconds
SHOWER_ENDED_DROP = 2.0  # % below the peak
NOT_RISING = 0.2  # %/min


@dataclass
class StartClock:
    """How long a start condition has held.

    Like a trigger, it fires once per stretch of the condition being true; the
    condition must go false before it can fire again.
    """

    since: float | None = None
    fired: bool = False

    def update(self, holds: bool, t: float, hold_for: float) -> bool:
        if not holds:
            self.since, self.fired = None, False
            return False
        if self.since is None:
            self.since = t
        if not self.fired and t - self.since >= hold_for:
            self.fired = True
            return True
        return False


@dataclass
class Run:
    reason: str
    started_at: float
    fan_on_at: float
    start_humidity: float
    peak_humidity: float
    shower_ended_at: float | None = None
    settled_since: float | None = None
    shower_run: bool = True  # False for a humid run until its peak climbs by the rise to shower
    alert_sent_at: float | None = None


@dataclass
class State:
    """The saved state. Opaque to callers; holds only JSON-friendly values."""

    window: RateWindow = field(default_factory=RateWindow)
    reference: float | None = None
    paused_by: list[str] = field(default_factory=list)  # pause entities that are on
    fast_rise: StartClock = field(default_factory=StartClock)
    hard_limit: StartClock = field(default_factory=StartClock)
    above_reference: StartClock = field(default_factory=StartClock)
    run: Run | None = None
    last_decision: str | None = None


def initial_state() -> State:
    return State()


def step(
    state: State, event, now: datetime, tuning: Tuning, config: Config
) -> tuple[State, list, Status]:
    s = copy.deepcopy(state)
    t = now.timestamp()
    actions: list = []

    if isinstance(event, HumiditySample):
        s.window.add_reading(t, event.value)
    elif isinstance(event, ReferenceSample):
        s.reference = event.value
    elif isinstance(event, PauseChanged):
        if event.on and event.entity_id not in s.paused_by:
            s.paused_by.append(event.entity_id)
        elif not event.on and event.entity_id in s.paused_by:
            s.paused_by.remove(event.entity_id)
    elif isinstance(event, Tick):
        s.window.tick(t)

    rate = s.window.rate()
    humidity = s.window.humidity
    if humidity is not None:
        _decide(s, t, humidity, rate, tuning, config, actions)

    return s, actions, _status(s, now, rate, tuning, config)


def _decide(s, t, humidity, rate, tuning, config, actions) -> None:
    fast_rise = s.fast_rise.update(
        rate is not None and rate > tuning.fast_rise_rate, t, FAST_RISE_FOR
    )
    hard_limit = s.hard_limit.update(humidity > tuning.hard_limit, t, HARD_LIMIT_FOR)
    reference = _usable_reference(s, config)
    above_reference = s.above_reference.update(
        reference is not None
        and humidity - reference > tuning.above_reference_to_start
        and rate is not None
        and rate >= tuning.reference_rise_rate,
        t,
        ABOVE_REFERENCE_FOR,
    )

    if s.run is None:
        if fast_rise:
            _start(s, t, humidity, "fast_rise", f"On: humidity rising {rate:.1f} %/min", actions)
        elif hard_limit:
            _start(
                s, t, humidity, "hard_limit",
                f"On: humidity {_n(humidity)}% is above the {_n(tuning.hard_limit)}% limit",
                actions,
            )
        elif above_reference:
            _start(
                s, t, humidity, "above_reference",
                f"On: humidity {_n(humidity)}% is {_n(humidity - reference)}% above "
                f"{config.reference_name} and rising",
                actions,
                shower_run=False,
            )
        return

    run = s.run
    if humidity >= run.peak_humidity:
        run.peak_humidity = humidity
        run.shower_ended_at = None
        if not run.shower_run and run.peak_humidity - run.start_humidity >= tuning.rise_to_shower:
            run.shower_run = True
    elif run.shower_ended_at is None and humidity <= run.peak_humidity - SHOWER_ENDED_DROP:
        run.shower_ended_at = t

    settled_now = (
        rate is not None
        and -tuning.settled_rate < rate < NOT_RISING
        and humidity <= run.peak_humidity - tuning.drop_from_peak
        and (reference is None or humidity <= reference + tuning.above_reference_to_start)
    )
    if not settled_now:
        run.settled_since = None
    elif run.settled_since is None:
        run.settled_since = t
    settled = run.settled_since is not None and t - run.settled_since >= tuning.settled_for * 60

    back_to_reference = (
        reference is not None
        and humidity <= reference + tuning.above_reference_to_stop
        and rate is not None
        and rate < NOT_RISING
    )

    past_minimum = t - run.started_at >= tuning.minimum_run_time * 60
    if past_minimum and back_to_reference:
        _end(
            s,
            f"Off: back within {_n(tuning.above_reference_to_stop)}% of {config.reference_name}",
            actions,
        )
        return
    if past_minimum and settled:
        _end(
            s,
            f"Off: settled at {_n(humidity)}%, "
            f"{_n(run.peak_humidity - humidity)}% below the peak",
            actions,
        )
        return

    # Not clear: the limits.
    if t >= _cap_at(run, tuning):
        if run.shower_run and run.alert_sent_at is None:
            _alert(s, t, humidity, 0, actions)
        _end(
            s,
            f"Off: on for {_n(tuning.never_run_longer_than)} min, the longest allowed",
            actions,
        )
        return

    if run.alert_sent_at is not None and t >= _extra_time_ends_at(run, tuning):
        _end(
            s,
            f"Off: still {_n(humidity)}% after "
            f"{_n(tuning.extra_run_time_after_alert)} min of extra run time",
            actions,
        )
        return

    alert_due_at = _alert_due_at(run, tuning)
    if alert_due_at is not None and t >= alert_due_at:
        more = min(tuning.extra_run_time_after_alert * 60, _cap_at(run, tuning) - t) / 60
        _alert(s, t, humidity, more, actions)
        return

    # Quiet ends for a run with no shower; like the blueprint, not held back by
    # the minimum run time.
    if not run.shower_run:
        elapsed = t - run.started_at
        if (
            elapsed >= tuning.give_up_after * 60
            and run.start_humidity - humidity < tuning.must_drop_by
        ):
            _end(
                s,
                f"Off: not helping, humidity down less than {_n(tuning.must_drop_by)}% "
                f"after {_n(tuning.give_up_after)} min",
                actions,
            )
        elif elapsed >= tuning.alert_after_shower * 60:
            _end(
                s,
                f"Off: no shower and not clear after {_n(tuning.alert_after_shower)} min",
                actions,
            )


def _start(s, t, humidity, reason, decision, actions, shower_run=True) -> None:
    s.run = Run(
        reason=reason,
        started_at=t,
        fan_on_at=t,
        start_humidity=humidity,
        peak_humidity=humidity,
        shower_run=shower_run,
    )
    s.last_decision = decision
    actions.append(FanOn())


def _alert(s, t, humidity, minutes_more, actions) -> None:
    run = s.run
    run.alert_sent_at = t
    if run.shower_ended_at is None:
        since = None
        s.last_decision = f"Not clearing: still {_n(humidity)}%, the shower never ended"
    else:
        since = (t - run.shower_ended_at) / 60
        s.last_decision = (
            f"Not clearing: still {_n(humidity)}% {since:.0f} min after the shower"
        )
    actions.append(
        Alert(humidity=humidity, minutes_since_shower_ended=since, minutes_more=minutes_more)
    )


def _alert_due_at(run: Run, tuning: Tuning) -> float | None:
    """When a shower run goes not clearing; None if it can't (yet)."""
    if not run.shower_run or run.alert_sent_at is not None or run.shower_ended_at is None:
        return None
    return run.shower_ended_at + tuning.alert_after_shower * 60


def _cap_at(run: Run, tuning: Tuning) -> float:
    """The overall cap, counted from the fan on time."""
    return run.fan_on_at + tuning.never_run_longer_than * 60


def _ends_by(run: Run, tuning: Tuning) -> float:
    """The latest the run can end: the overall cap, or the end of the extra run time."""
    if run.alert_sent_at is None:
        return _cap_at(run, tuning)
    return min(_cap_at(run, tuning), _extra_time_ends_at(run, tuning))


def _extra_time_ends_at(run: Run, tuning: Tuning) -> float:
    return run.alert_sent_at + tuning.extra_run_time_after_alert * 60


def _end(s, decision, actions) -> None:
    s.run = None
    s.last_decision = decision
    actions.append(FanOff())


def _usable_reference(s: State, config: Config) -> float | None:
    """The reference, unless there is none, it is unavailable or it is paused."""
    if not config.has_reference or s.paused_by:
        return None
    return s.reference


def _status(s: State, now: datetime, rate, tuning: Tuning, config: Config) -> Status:
    run = s.run
    reference = _usable_reference(s, config)

    def at(ts):
        return None if ts is None else datetime.fromtimestamp(ts, tz=now.tzinfo)

    if run is None:
        stop_target = None
    elif reference is not None:
        stop_target = reference + tuning.above_reference_to_stop
    else:
        stop_target = run.peak_humidity - tuning.drop_from_peak

    attributes = {
        "reason": run.reason if run else None,
        "started_at": at(run.started_at) if run else None,
        "shower_ended_at": at(run.shower_ended_at) if run else None,
        "alert_due_at": at(_alert_due_at(run, tuning)) if run else None,
        "ends_by": at(_ends_by(run, tuning)) if run else None,
        "start_humidity": run.start_humidity if run else None,
        "peak_humidity": run.peak_humidity if run else None,
        "stop_target": stop_target,
        "reference_humidity": s.reference if config.has_reference else None,
        "reference_paused": bool(s.paused_by),
        "alert_sent": run.alert_sent_at is not None if run else False,
        "shower_run": run.shower_run if run else False,
        "last_decision": s.last_decision,
        "updated_at": now,
    }
    if run is None:
        value = "idle"
    elif run.alert_sent_at is not None:
        value = "not_clearing"
    else:
        value = "shower" if run.shower_run else "humid"
    return Status(value=value, attributes=attributes, rate=rate)


def _n(value: float) -> str:
    """A humidity for a sentence: at most one decimal, no trailing zero."""
    return f"{round(value, 1):g}"
