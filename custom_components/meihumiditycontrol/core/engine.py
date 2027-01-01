"""The decision core's step: saved state + event + time -> state, actions, status."""

from __future__ import annotations

import copy
import dataclasses
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import Any

from .model import (
    Alert,
    AutomaticControlChanged,
    Config,
    ExtendPressed,
    FanChanged,
    FanOff,
    FanOn,
    HumiditySample,
    PauseChanged,
    ReferenceSample,
    RunPressed,
    Started,
    Status,
    StatusValue,
    StopPressed,
    Tick,
    Tuning,
)
from .rate import RateWindow

FAST_RISE_FOR = 60  # seconds
HARD_LIMIT_FOR = 120  # seconds
ABOVE_REFERENCE_FOR = 120  # seconds
EXTEND_BY = 15 * 60  # seconds
SHOWER_ENDED_DROP = 2.0  # % below the peak
SECOND_SHOWER_RISE = 2.5  # % above the lowest humidity since the shower ended
NOT_RISING = 0.2  # %/min, for back to the reference only; settled allows no rise (ADR 0001)
START_UP_WAIT = 120  # seconds: wait this long after start-up for a humidity value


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


class RunKind(StrEnum):
    """What kind of run it is. A humid run becomes a shower run on a sign of a shower;
    a shower run with its alert sent is not clearing, until a second shower."""

    MANUAL = "manual"
    HUMID = "humid"
    SHOWER = "shower"


@dataclass
class Extensions:
    """Seconds added to each of a run's limits by Extend presses."""

    manual: float = 0  # the manual run time
    give_up: float = 0  # give up after (not helping)
    no_shower: float = 0  # the no-shower end
    alert: float = 0  # alert after the shower
    after_alert: float = 0  # the extra run time after the alert
    cap: float = 0  # the overall cap


@dataclass
class Run:
    kind: RunKind
    # Why it started: fast_rise, hard_limit, rise_to_shower, above_reference, manual or restart.
    reason: str
    started_at: float
    fan_on_at: float
    start_humidity: float
    peak_humidity: float  # the latest shower's peak, which the rules use
    shower_ended_at: float | None = None
    lowest_humidity: float | None = None  # since the shower ended; shower runs only
    settled_since: float | None = None
    alert_sent_at: float | None = None
    extra: Extensions = field(default_factory=Extensions)
    run_id: int = 0  # the run's identity, for replies to its alert; unique over time
    # Left out, or saved before they existed, these two start from the run's own values.
    highest_humidity: float | None = None  # of the whole run, for the run log
    minimum_counts_from: float | None = None  # when the minimum run time counts from
    # Left out, or saved before it existed, this one starts from the next reading.
    lowest_in_manual_run: float | None = None  # since the run started; manual runs only

    def __post_init__(self) -> None:
        if self.highest_humidity is None:
            self.highest_humidity = self.peak_humidity
        if self.minimum_counts_from is None:
            self.minimum_counts_from = self.started_at


class EndReason(StrEnum):
    """Why a run ended (the glossary's end reasons)."""

    SETTLED = "settled"
    BACK_TO_REFERENCE = "back_to_reference"
    NOT_HELPING = "not_helping"
    NOT_CLEAR_IN_TIME = "not_clear_in_time"  # a humid run with no shower
    TIME_UP = "time_up"  # a manual run's time
    EXTRA_TIME_UP = "extra_time_up"  # after not clearing
    OVERALL_CAP = "overall_cap"
    STOPPED = "stopped"
    TURNED_OFF_BY_HAND = "turned_off_by_hand"
    HANDS_OFF = "hands_off"
    BECAME_HUMID = "became_humid"  # a conversion
    BECAME_SHOWER = "became_shower"  # a conversion


class LogKind(StrEnum):
    """What a run log entry is: a run of its kind, or a stretch of hands off."""

    MANUAL = "manual"
    HUMID = "humid"
    SHOWER = "shower"
    HANDS_OFF = "hands_off"


@dataclass
class LogEntry:
    """One entry in the run log: a finished run, or a stretch of hands off, which
    has no peak, end reason or decision. Times are timestamps."""

    kind: LogKind
    start: float
    end: float | None  # None: a hands-off stretch still going
    peak: float | None = None
    end_reason: EndReason | None = None
    decision: str | None = None
    not_clearing_at: float | None = None  # if it was not clearing at its end: since when


RUN_LOG_KEEPS = 24 * 3600  # seconds: entries that ended longer ago are dropped


@dataclass
class State:
    """The saved state. Opaque to callers; holds only JSON-friendly values."""

    window: RateWindow = field(default_factory=RateWindow)
    reference: float | None = None
    reference_paused_by: list[str] = field(default_factory=list)  # pause entities that are on
    fast_rise: StartClock = field(default_factory=StartClock)
    hard_limit: StartClock = field(default_factory=StartClock)
    above_reference: StartClock = field(default_factory=StartClock)
    run: Run | None = None
    last_decision: str | None = None
    automatic: bool = True  # Automatic control; off is hands off
    started_at: float | None = None  # start-up, while still waiting for a humidity value
    fan_available: bool = True
    owed: bool | None = None  # fan on (True) / off (False) due while the fan was unavailable
    last_run_id: int = 0  # the latest run's run_id; the next one is always larger
    fan_on: bool | None = None  # as the fan last reported; None while unavailable or unknown
    run_log: list[LogEntry] = field(default_factory=list)  # oldest first


# 3: no rate window (it starts afresh at every Started); a run has one kind and its
#    Extend offsets in one place; run ids are start times; reference_paused_by.
#    The run log came later; a version 3 state saved without one loads with an empty log.
#    So did a run's lowest_humidity, highest_humidity, minimum_counts_from and
#    lowest_in_manual_run; see Run.
STATE_VERSION = 3
NOT_SAVED = ("window",)  # rebuilt at every Started, so saving it would only cost writes


def initial_state() -> State:
    return State()


def dump_state(state: State) -> dict[str, Any]:
    """The state as plain JSON values, for the controller to store. It changes only
    when something worth keeping does, not on every tick."""
    saved = dataclasses.asdict(state)
    for name in NOT_SAVED:
        del saved[name]
    return {"version": STATE_VERSION, "state": saved}


def load_state(data: dict[str, Any] | None) -> State:
    """The state from what `dump_state` returned; nothing saved (None) or a saved state
    from an unknown version gives the initial state. A state saved by version 2 is
    carried over."""
    if not data or data.get("version") not in (2, STATE_VERSION):
        return initial_state()
    saved = dict(data["state"])
    if data["version"] == 2:
        saved = _from_version_2(saved)
    for name in NOT_SAVED:
        saved.pop(name, None)
    for clock in ("fast_rise", "hard_limit", "above_reference"):
        saved[clock] = StartClock(**saved[clock])
    if saved["run"] is not None:
        run = dict(saved["run"])
        run["kind"] = RunKind(run["kind"])
        run["extra"] = Extensions(**run["extra"])
        saved["run"] = Run(**run)
    saved["run_log"] = [
        LogEntry(
            **{
                **entry,
                "kind": LogKind(entry["kind"]),
                "end_reason": entry["end_reason"] and EndReason(entry["end_reason"]),
            }
        )
        for entry in saved.get("run_log", [])
    ]
    return State(**saved)


def _from_version_2(saved: dict[str, Any]) -> dict[str, Any]:
    """Version 2 spread a run's kind over `manual` and `shower_run`, kept its Extend
    offsets as `extra_*` fields, counted runs in `runs` and called the pause entities
    that are on `paused_by`."""
    saved["last_run_id"] = saved.pop("runs", 0)
    saved["reference_paused_by"] = saved.pop("paused_by", [])
    if saved["run"] is not None:
        run = dict(saved["run"])
        manual, shower_run = run.pop("manual", False), run.pop("shower_run", True)
        run["kind"] = (
            RunKind.MANUAL if manual else RunKind.SHOWER if shower_run else RunKind.HUMID
        )
        run["extra"] = {
            f.name: run.pop(f"extra_{f.name}", 0) for f in dataclasses.fields(Extensions)
        }
        saved["run"] = run
    return saved


def step(
    state: State, event, now: datetime, tuning: Tuning, config: Config
) -> tuple[State, list, Status]:
    s = copy.deepcopy(state)
    t = now.timestamp()
    actions: list = []
    if isinstance(event, (FanChanged, Started)):
        s.fan_on = event.fan_on if isinstance(event, Started) else event.on

    if isinstance(event, FanChanged) and (event.on is None or not s.fan_available):
        _fan_availability(s, event, actions)
    elif isinstance(event, HumiditySample):
        if event.value is None:  # an outage: the rate starts afresh when it returns
            s.window = RateWindow()
        else:
            s.window.add_reading(t, event.value)
    elif isinstance(event, ReferenceSample):
        s.reference = event.value
    elif isinstance(event, PauseChanged):
        if event.on and event.entity_id not in s.reference_paused_by:
            s.reference_paused_by.append(event.entity_id)
        elif not event.on and event.entity_id in s.reference_paused_by:
            s.reference_paused_by.remove(event.entity_id)
    elif isinstance(event, Tick):
        s.window.tick(t)
    elif isinstance(event, Started):
        _started(s, t, event, actions)
    elif isinstance(event, AutomaticControlChanged):
        _automatic_control(s, t, event)
    elif isinstance(event, (StopPressed, ExtendPressed)) and _stale(s, event):
        pass  # a reply to an alert whose run has ended
    elif isinstance(event, StopPressed):
        _end(s, t, EndReason.STOPPED, "Off: stopped", actions)
    elif not s.automatic:
        pass  # hands off: fan changes, Run and Extend do nothing
    elif isinstance(event, FanChanged) and not event.by_helper:
        if event.on and s.run is None:
            _start_manual(s, t, "On: turned on by hand", actions, fan_on=False)
        elif not event.on and s.run is not None:
            _finish_run(s, t, EndReason.TURNED_OFF_BY_HAND, "Off: turned off by hand")
    elif isinstance(event, RunPressed):
        if s.run is None:
            _start_manual(s, t, "On: Run pressed", actions, fan_on=True)
    elif isinstance(event, ExtendPressed):
        if s.run is not None:
            _extend(s.run, t, tuning)
            s.last_decision = "Extended by 15 min"

    rate = s.window.rate()
    humidity = s.window.humidity
    if not s.automatic:
        pass
    elif humidity is not None:
        s.started_at = None
        _decide(s, t, humidity, rate, tuning, config, actions)
    elif s.started_at is None or t - s.started_at >= START_UP_WAIT:
        _decide_without_humidity(s, t, tuning, actions)

    if not s.fan_available:
        for action in actions:
            if isinstance(action, (FanOn, FanOff)):
                s.owed = isinstance(action, FanOn)

    s.run_log = [
        entry for entry in s.run_log if entry.end is None or t - entry.end <= RUN_LOG_KEEPS
    ]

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
            seen = _condition_seen("fast_rise", humidity, rate, tuning)
            _start(s, t, humidity, "fast_rise", f"On: {seen}", actions)
        elif hard_limit:
            seen = _condition_seen("hard_limit", humidity, rate, tuning)
            _start(s, t, humidity, "hard_limit", f"On: {seen}", actions)
        elif above_reference:
            _start(
                s, t, humidity, "above_reference",
                f"On: humidity {_rounded(humidity)}% is {_rounded(humidity - reference)}% above "
                f"{config.reference_name} and rising",
                actions,
                kind=RunKind.HUMID,
            )
        return

    run = s.run
    if run.highest_humidity is None or humidity > run.highest_humidity:
        run.highest_humidity = humidity
    if run.kind is RunKind.MANUAL:
        _decide_manual(s, t, humidity, rate, reference, tuning, config, actions)
        return

    if _second_shower(run, humidity):
        _begin_second_shower(s, t, humidity)
    elif humidity >= run.peak_humidity:
        run.peak_humidity = humidity
        run.shower_ended_at = run.lowest_humidity = None
        if run.peak_humidity - run.start_humidity >= tuning.rise_to_shower:
            run.kind = RunKind.SHOWER
    elif run.shower_ended_at is None and humidity <= run.peak_humidity - SHOWER_ENDED_DROP:
        run.shower_ended_at = t
    if _shower_condition_held(s, run, t) is not None:
        run.kind = RunKind.SHOWER
    if run.kind is RunKind.SHOWER and run.shower_ended_at is not None:
        run.lowest_humidity = (
            humidity if run.lowest_humidity is None else min(run.lowest_humidity, humidity)
        )

    settled_now = (
        rate is not None
        and -tuning.settled_rate < rate <= 0  # flat or falling slowly, never rising (ADR 0001)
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

    past_minimum = t >= _minimum_ends_at(run, tuning)
    if past_minimum and back_to_reference:
        _end(
            s, t, EndReason.BACK_TO_REFERENCE,
            f"Off: back within {_rounded(tuning.above_reference_to_stop)}% of "
            f"{config.reference_name}",
            actions,
        )
        return
    if past_minimum and settled:
        _end(
            s, t, EndReason.SETTLED,
            f"Off: settled at {_rounded(humidity)}%, "
            f"{_rounded(run.peak_humidity - humidity)}% below the peak",
            actions,
        )
        return

    # Not clear: the limits.
    if t >= _cap_at(run, tuning):
        if run.kind is RunKind.SHOWER and run.alert_sent_at is None:
            _alert(s, t, humidity, 0, actions)
        _end_at_cap(s, t, tuning, actions)
        return

    if run.alert_sent_at is not None and t >= _extra_time_ends_at(run, tuning):
        _end(
            s, t, EndReason.EXTRA_TIME_UP,
            f"Off: still {_rounded(humidity)}% after "
            f"{_rounded(tuning.extra_run_time_after_alert)} min of extra run time",
            actions,
        )
        return

    alert_due_at = _alert_due_at(run, tuning)
    if alert_due_at is not None and t >= alert_due_at:
        more = min(tuning.extra_run_time_after_alert * 60, _cap_at(run, tuning) - t) / 60
        _alert(s, t, humidity, more, actions)
        return

    # Quiet ends for a run with no shower.
    if run.kind is RunKind.HUMID:
        if t >= _give_up_at(run, tuning) and not _helping(run, humidity, tuning):
            _end(
                s, t, EndReason.NOT_HELPING,
                f"Off: not helping, humidity down less than {_rounded(tuning.must_drop_by)}% "
                f"after {_rounded(tuning.give_up_after)} min",
                actions,
            )
        elif t >= _no_shower_ends_at(run, tuning):
            _end(
                s, t, EndReason.NOT_CLEAR_IN_TIME,
                f"Off: no shower and not clear after {_rounded(tuning.alert_after_shower)} min",
                actions,
            )


def _second_shower(run: Run, humidity: float) -> bool:
    """Whether humidity has climbed far enough since the shower ended to be another
    shower. Rounded, so that a rise of exactly the threshold counts."""
    return (
        run.lowest_humidity is not None
        and round(humidity - run.lowest_humidity, 2) >= SECOND_SHOWER_RISE
    )


def _begin_second_shower(s, t, humidity) -> None:
    """Judge the run by its second shower from now on. It stays the same run, with the
    same overall cap and Extend presses; one that was not clearing can alert again."""
    run = s.run
    s.last_decision = (
        f"Another shower: humidity up {_rounded(humidity - run.lowest_humidity)}% "
        f"since {_rounded(run.lowest_humidity)}%"
    )
    run.peak_humidity = humidity
    run.shower_ended_at = run.lowest_humidity = run.settled_since = None
    run.alert_sent_at = None
    run.minimum_counts_from = t


def _shower_condition_held(s: State, run: Run, t: float) -> str | None:
    """The sign of a shower that humid and manual runs share: a fast rise or the hard
    limit holding for its usual time during the run, however long it held before.
    Returns which one, as a run's reason."""
    if _held_during(s.fast_rise, run, t, FAST_RISE_FOR):
        return "fast_rise"
    if _held_during(s.hard_limit, run, t, HARD_LIMIT_FOR):
        return "hard_limit"
    return None


def _condition_seen(condition: str, humidity: float, rate: float, tuning: Tuning) -> str:
    """A fast rise or the hard limit, as words for a decision."""
    if condition == "fast_rise":
        return f"humidity rising {rate:.1f} %/min"
    return f"humidity {_rounded(humidity)}% is above the {_rounded(tuning.hard_limit)}% limit"


def _held_during(clock: StartClock, run: Run, t: float, hold_for: float) -> bool:
    """Whether a start condition has held for `hold_for` since the run started."""
    return clock.since is not None and t - max(clock.since, run.started_at) >= hold_for


def _decide_without_humidity(s, t, tuning, actions) -> None:
    """The humidity sensor has no value: start nothing; only time can end a run."""
    run = s.run
    if run is None:
        return
    if t >= _cap_at(run, tuning):
        if run.kind is RunKind.SHOWER and run.alert_sent_at is None:
            _alert(s, t, None, 0, actions)
        _end_at_cap(s, t, tuning, actions)
    elif run.alert_sent_at is not None and t >= _extra_time_ends_at(run, tuning):
        _end(
            s, t, EndReason.EXTRA_TIME_UP,
            f"Off: {_rounded(tuning.extra_run_time_after_alert)} min of extra run time are up, "
            "the humidity sensor is unavailable",
            actions,
        )
    elif run.kind is RunKind.MANUAL and t >= _manual_ends_at(run, tuning):
        _end_time_up(s, t, tuning, actions)


def _decide_manual(s, t, humidity, rate, reference, tuning, config, actions) -> None:
    """A manual run becomes a shower run at the first sign of a shower. With none, it ends
    when its time is up: off in a dry room, converted in a humid one."""
    run = s.run
    if run.peak_humidity is None or humidity > run.peak_humidity:
        run.peak_humidity = humidity
    if run.lowest_in_manual_run is None or humidity < run.lowest_in_manual_run:
        run.lowest_in_manual_run = humidity
    if t >= _cap_at(run, tuning):
        _end_at_cap(s, t, tuning, actions)
        return
    # Rounded, so that a rise of exactly the rise to shower counts.
    rise = round(humidity - run.lowest_in_manual_run, 2)
    if rise >= tuning.rise_to_shower:
        _convert(
            s, t, humidity, "rise_to_shower",
            f"Shower during manual run: humidity up {_rounded(rise)}% "
            f"since {_rounded(run.lowest_in_manual_run)}%",
        )
        return
    condition = _shower_condition_held(s, run, t)
    if condition is not None:
        seen = _condition_seen(condition, humidity, rate, tuning)
        _convert(s, t, humidity, condition, f"Shower during manual run: {seen}")
        return
    if t < _manual_ends_at(run, tuning):
        return
    # A fast rise or the hard limit counts here even if it hasn't held for its usual time.
    up = "Manual run time up"
    if rate is not None and rate > tuning.fast_rise_rate:
        seen = _condition_seen("fast_rise", humidity, rate, tuning)
        _convert(s, t, humidity, "fast_rise", f"{up}, {seen}")
    elif humidity > tuning.hard_limit:
        seen = _condition_seen("hard_limit", humidity, rate, tuning)
        _convert(s, t, humidity, "hard_limit", f"{up}, {seen}")
    elif reference is not None and humidity - reference > tuning.above_reference_to_start:
        _convert(
            s, t, humidity, "above_reference",
            f"{up}, humidity {_rounded(humidity)}% is {_rounded(humidity - reference)}% above "
            f"{config.reference_name}",
            kind=RunKind.HUMID,
        )
    else:
        _end_time_up(s, t, tuning, actions)


def _convert(s, t, humidity, reason, decision, kind=RunKind.SHOWER) -> None:
    """End the manual run and begin a new one in its place; the fan stays on."""
    became = EndReason.BECAME_HUMID if kind is RunKind.HUMID else EndReason.BECAME_SHOWER
    fan_on_at = s.run.fan_on_at
    _finish_run(s, t, became, decision)
    s.run = _new_run(
        s,
        reason=reason,
        started_at=t,
        fan_on_at=fan_on_at,
        start_humidity=humidity,
        peak_humidity=humidity,
        kind=kind,
    )


def _new_run(s, **fields) -> Run:
    """A run with an identity of its own: its start time in milliseconds, so a run
    begun after the saved state was lost never takes an earlier run's identity."""
    s.last_run_id = max(int(fields["started_at"] * 1000), s.last_run_id + 1)
    return Run(run_id=s.last_run_id, **fields)


def _stale(s, event) -> bool:
    """A Turn off / Keep going reply for a run that is not the current one."""
    return event.run_id is not None and (s.run is None or s.run.run_id != event.run_id)


def _start(s, t, humidity, reason, decision, actions, kind=RunKind.SHOWER) -> None:
    s.run = _new_run(
        s,
        reason=reason,
        started_at=t,
        fan_on_at=t,
        start_humidity=humidity,
        peak_humidity=humidity,
        kind=kind,
    )
    s.last_decision = decision
    actions.append(FanOn())


def _automatic_control(s, t, event) -> None:
    """Off: hands off, leaving the fan as it is. On: pick up from the room as it is."""
    if event.on == s.automatic:
        return
    s.automatic = event.on
    if not event.on:
        _finish_run(s, t, EndReason.HANDS_OFF, "Hands off: automatic control turned off")
        s.run_log.append(LogEntry(kind=LogKind.HANDS_OFF, start=t, end=None))
        s.owed = None  # hands off switches nothing
        return
    for entry in s.run_log:
        if entry.kind is LogKind.HANDS_OFF and entry.end is None:
            entry.end = t
    s.run = None
    # Start conditions are judged afresh from here, like triggers set up now.
    s.fast_rise, s.hard_limit, s.above_reference = StartClock(), StartClock(), StartClock()
    if event.fan_on:
        _start_manual(s, t, "Automatic control on with the fan on", [], fan_on=False)
    else:
        s.last_decision = "Automatic control on"


def _fan_availability(s, event, actions) -> None:
    """The fan went unavailable, or came back: send again what it missed."""
    if event.on is None:
        s.fan_available = False
        return
    s.fan_available = True
    if s.owed is not None and s.owed != event.on and s.automatic:
        actions.append(FanOn() if s.owed else FanOff())
    s.owed = None


def _started(s, t, event, actions) -> None:
    """Continue from the saved state: a saved run resumes with the fan on; a fan
    found on with no run is timed out as a manual run.

    The rate starts afresh, and nothing is decided until the humidity sensor
    reports or the start-up wait is over. Pause entities are forgotten: the
    controller sends the ones it is set up with again (Configure may have
    taken one out while it was on)."""
    s.window = RateWindow()
    s.reference_paused_by = []
    s.started_at = t
    s.fan_available = event.fan_on is not None
    s.owed = None
    if not s.automatic:
        return
    if s.run is not None:
        if event.fan_on is not True:
            actions.append(FanOn())
        return
    if event.fan_on:
        _start_manual(s, t, "On: found on at start-up", [], fan_on=False)
        s.run.reason = "restart"


def _start_manual(s, t, decision, actions, fan_on) -> None:
    """A manual run; `fan_on` says whether the helper must turn the fan on itself."""
    humidity = s.window.humidity
    s.run = _new_run(
        s,
        reason="manual",
        started_at=t,
        fan_on_at=t,
        start_humidity=humidity,
        peak_humidity=humidity,
        kind=RunKind.MANUAL,
    )
    s.last_decision = decision
    if fan_on:
        actions.append(FanOn())


def _alert(s, t, humidity, minutes_more, actions) -> None:
    run = s.run
    run.alert_sent_at = t
    if humidity is None:
        since = None if run.shower_ended_at is None else (t - run.shower_ended_at) / 60
        s.last_decision = "Not clearing: the humidity sensor is unavailable"
    elif run.shower_ended_at is None:
        since = None
        s.last_decision = f"Not clearing: still {_rounded(humidity)}%, the shower never ended"
    else:
        since = (t - run.shower_ended_at) / 60
        s.last_decision = (
            f"Not clearing: still {_rounded(humidity)}% {since:.0f} min after the shower"
        )
    actions.append(
        Alert(
            humidity=humidity,
            minutes_since_shower_ended=since,
            minutes_more=minutes_more,
            run_id=run.run_id,
        )
    )


def _alert_due_at(run: Run, tuning: Tuning) -> float | None:
    """When a shower run goes not clearing; None if it can't (yet)."""
    if run.kind is not RunKind.SHOWER or run.alert_sent_at is not None or run.shower_ended_at is None:
        return None
    return run.shower_ended_at + tuning.alert_after_shower * 60 + run.extra.alert


def _extend(run: Run, t: float, tuning: Tuning) -> None:
    """Push back the limit that would next end or alert the run, plus the overall cap."""
    extra = run.extra
    if run.kind is RunKind.MANUAL:
        extra.manual += EXTEND_BY
    elif run.alert_sent_at is not None:
        extra.after_alert += EXTEND_BY
    elif run.kind is RunKind.SHOWER:
        extra.alert += EXTEND_BY
    elif t < _give_up_at(run, tuning):
        extra.give_up += EXTEND_BY
    else:  # past give up after: only the no-shower end can still end it quietly
        extra.no_shower += EXTEND_BY
    extra.cap += EXTEND_BY


def _give_up_at(run: Run, tuning: Tuning) -> float:
    return _not_before_minimum(
        run, run.started_at + tuning.give_up_after * 60 + run.extra.give_up, tuning
    )


def _no_shower_ends_at(run: Run, tuning: Tuning) -> float:
    return _not_before_minimum(
        run, run.started_at + tuning.alert_after_shower * 60 + run.extra.no_shower, tuning
    )


def _manual_ends_at(run: Run, tuning: Tuning) -> float:
    return _not_before_minimum(
        run, run.started_at + tuning.manual_run_time * 60 + run.extra.manual, tuning
    )


def _cap_at(run: Run, tuning: Tuning) -> float:
    """The overall cap, counted from the fan on time."""
    return run.fan_on_at + tuning.never_run_longer_than * 60 + run.extra.cap


def _ends_by(run: Run, humidity: float | None, tuning: Tuning) -> float:
    """The latest the run can end as things stand: the earliest of its own ends
    and the overall cap."""
    ends = [_cap_at(run, tuning)]
    if run.kind is RunKind.MANUAL:
        ends.append(_manual_ends_at(run, tuning))
    elif run.alert_sent_at is not None:
        ends.append(_extra_time_ends_at(run, tuning))
    elif run.kind is RunKind.HUMID:
        ends.append(_no_shower_ends_at(run, tuning))
        if humidity is not None and not _helping(run, humidity, tuning):
            ends.append(_give_up_at(run, tuning))
    return min(ends)


def _helping(run: Run, humidity: float, tuning: Tuning) -> bool:
    return run.start_humidity - humidity >= tuning.must_drop_by


def _extra_time_ends_at(run: Run, tuning: Tuning) -> float:
    return _not_before_minimum(
        run,
        run.alert_sent_at + tuning.extra_run_time_after_alert * 60 + run.extra.after_alert,
        tuning,
    )


def _not_before_minimum(run: Run, end: float, tuning: Tuning) -> float:
    """An automatic end, held back to the minimum run time. Only Stop, a fan turned off
    by hand, hands off and the overall cap end a run sooner."""
    return max(end, _minimum_ends_at(run, tuning))


def _minimum_ends_at(run: Run, tuning: Tuning) -> float:
    return run.minimum_counts_from + tuning.minimum_run_time * 60


def _end_time_up(s, t, tuning, actions) -> None:
    _end(
        s,
        t,
        EndReason.TIME_UP,
        f"Off: manual run time of {_rounded(tuning.manual_run_time)} min is up",
        actions,
    )


def _end_at_cap(s, t, tuning, actions) -> None:
    _end(
        s,
        t,
        EndReason.OVERALL_CAP,
        f"Off: on for {_rounded(tuning.never_run_longer_than)} min, the longest allowed",
        actions,
    )


def _end(s, t, end_reason, decision, actions) -> None:
    """The usual end of a run: finish it, and turn the fan off."""
    _finish_run(s, t, end_reason, decision)
    actions.append(FanOff())


def _finish_run(s, t, end_reason, decision) -> None:
    """End the run, if there is one, without touching the fan: log it with its end
    reason and decision, and make the decision the last one."""
    run = s.run
    s.run = None
    s.last_decision = decision
    if run is None:
        return
    s.run_log.append(
        LogEntry(
            kind=LogKind(run.kind),
            start=run.started_at,
            end=t,
            peak=run.highest_humidity,
            end_reason=end_reason,
            decision=decision,
            not_clearing_at=run.alert_sent_at,
        )
    )


def _usable_reference(s: State, config: Config) -> float | None:
    """The reference, unless there is none, it is unavailable or it is paused."""
    if not config.has_reference or s.reference_paused_by:
        return None
    return s.reference


def _status(s: State, now: datetime, rate, tuning: Tuning, config: Config) -> Status:
    run = s.run
    reference = _usable_reference(s, config)

    def at(ts):
        return None if ts is None else datetime.fromtimestamp(ts, tz=now.tzinfo)

    # Only where back to the reference can end the run: a manual run ends on time.
    stop_target = None
    if run is not None and run.kind is not RunKind.MANUAL and reference is not None:
        stop_target = reference + tuning.above_reference_to_stop

    attributes = {
        "reason": run.reason if run else None,
        "started_at": at(run.started_at) if run else None,
        "fan_on_at": at(run.fan_on_at) if run else None,
        "shower_ended_at": at(run.shower_ended_at) if run else None,
        "alert_due_at": at(_alert_due_at(run, tuning)) if run else None,
        "ends_by": at(_ends_by(run, s.window.humidity, tuning)) if run else None,
        "start_humidity": run.start_humidity if run else None,
        "peak_humidity": run.peak_humidity if run else None,
        "stop_target": stop_target,
        "reference_humidity": s.reference if config.has_reference else None,
        "reference_paused": bool(s.reference_paused_by),
        "reference_paused_by": [config.pause_names.get(e, e) for e in s.reference_paused_by],
        "humidity": s.window.humidity,
        "humidity_available": s.window.humidity is not None,
        "fan_on": s.fan_on,
        "alert_sent": run.alert_sent_at is not None if run else False,
        "not_clearing_at": at(run.alert_sent_at) if run else None,
        "shower_run": run.kind is RunKind.SHOWER if run else False,
        "last_decision": s.last_decision,
        "updated_at": now,
        "run_log": [_logged(entry, at) for entry in s.run_log],
    }
    if not s.automatic:
        value = StatusValue.HANDS_OFF
    elif run is None:
        value = StatusValue.IDLE
    elif run.alert_sent_at is not None:
        value = StatusValue.NOT_CLEARING
    else:
        value = StatusValue(run.kind)
    return Status(value=value, attributes=attributes, rate=rate)


def _logged(entry: LogEntry, at) -> dict[str, Any]:
    """A run log entry as the Status sensor shows it: times as datetimes."""
    return {
        **dataclasses.asdict(entry),
        "start": at(entry.start),
        "end": at(entry.end),
        "not_clearing_at": at(entry.not_clearing_at),
    }


def _rounded(value: float) -> str:
    """A humidity (or a setting) rounded for a sentence: at most one decimal, no
    trailing zero."""
    return f"{round(value, 1):g}"
