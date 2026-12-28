"""Replay recorded master bath history through the decision core's step.

Modelled on docs/reference/blueprint_replay.py. Every recorded reading of the
bathroom humidity, the reference and the pause entity is sent at its own
timestamp, as the controller would send it, and a tick follows every 30
seconds; an unavailable or unknown reading is sent as None. The recorded fan
state is the blueprint's doing, so it is not fed in. The recorded rate (the
blueprint's Derivative helper) is not fed in either; with `probe_rate` the
core's rate is read at each of its rows to compare.

Before the window starts, the last value each entity had is sent as the
starting state, so the window begins the way the controller would see it.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

from custom_components.meihumiditycontrol.core import (
    Alert,
    Config,
    FanOff,
    FanOn,
    HumiditySample,
    PauseChanged,
    ReferenceSample,
    Tick,
    Tuning,
    initial_state,
    step,
)

FIXTURE = Path(__file__).parent / "fixtures" / "master_bath_2026-12-17_to_2026-12-27.csv"
BATH = "sensor.master_bathroom_environmental_sensor_humidity"
RATE = "sensor.master_bathroom_master_bathroom_environmental_sensor_master_bathroom_humidity_rate"
BEDROOM = "sensor.master_bedroom_environmental_sensor_humidity"
WINDOW_FAN = "switch.whole_house_fan"
TICK = timedelta(seconds=30)
TZ = datetime.fromisoformat("2026-12-17T00:00:00-05:00").tzinfo


def _number(state: str) -> float | None:
    try:
        return float(state)
    except ValueError:
        return None  # unavailable, unknown or empty


def _load() -> list[tuple[datetime, str, str]]:
    with FIXTURE.open() as f:
        rows = [
            (datetime.fromisoformat(r["timestamp"]), r["entity"], r["state"])
            for r in csv.DictReader(f)
            if r["entity"] in (BATH, BEDROOM, WINDOW_FAN, RATE)
        ]
    return sorted(rows, key=lambda r: r[0])


_HISTORY = _load()


def _event(entity: str, state: str):
    if entity == BATH:
        return HumiditySample(_number(state))  # None while unavailable
    if entity == BEDROOM:
        return ReferenceSample(_number(state))
    if entity == RATE:
        return None  # the blueprint's Derivative helper: compared, never fed
    return PauseChanged(WINDOW_FAN, state == "on")


@dataclass
class Run:
    on: datetime
    off: datetime | None = None
    reason: str | None = None
    shower_ended: datetime | None = None
    alerts: list[datetime] = field(default_factory=list)
    off_decision: str | None = None


@dataclass
class Replay:
    runs: list[Run]
    statuses: list[tuple[datetime, object]]
    # (time, recorded Derivative helper value, the core's rate) at each recorded rate row
    rates: list[tuple[datetime, float, float | None]] = field(default_factory=list)

    def run_at(self, t: datetime) -> Run | None:
        """The run the fan was on for at `t`."""
        return next((r for r in self.runs if r.on <= t and (r.off is None or t < r.off)), None)


def at(text: str) -> datetime:
    """A local time in the fixture's zone, e.g. "2026-12-27 13:01"."""
    return datetime.fromisoformat(text).replace(tzinfo=TZ)


def replay(
    start: str, end: str, tuning: Tuning | None = None, probe_rate: bool = False
) -> Replay:
    tuning = tuning or Tuning()
    config = Config(has_reference=True, reference_name="the bedroom")
    t0, t_end = at(start), at(end)
    state = initial_state()
    runs: list[Run] = []
    rates: list[tuple[datetime, float, float | None]] = []
    statuses: list[tuple[datetime, object]] = []

    def send(event, now):
        nonlocal state
        state, actions, status = step(state, event, now, tuning, config)
        statuses.append((now, status))
        for action in actions:
            if isinstance(action, FanOn):
                runs.append(Run(on=now, reason=status.attributes["reason"]))
            elif isinstance(action, Alert):
                runs[-1].alerts.append(now)
            elif isinstance(action, FanOff):
                runs[-1].off = now
                runs[-1].off_decision = status.attributes["last_decision"]
        if runs and runs[-1].off is None and status.attributes["shower_ended_at"]:
            runs[-1].shower_ended = status.attributes["shower_ended_at"]

    # The starting state: each entity's last value before the window.
    last: dict[str, str] = {}
    for ts, entity, value in _HISTORY:
        if ts >= t0:
            break
        last[entity] = value
    for entity, value in last.items():
        event = _event(entity, value)
        if event is not None:
            send(event, t0)

    pending = [r for r in _HISTORY if t0 <= r[0] <= t_end]
    i = 0
    now = t0
    while now <= t_end:
        while i < len(pending) and pending[i][0] <= now:
            ts, entity, value = pending[i]
            event = _event(entity, value)
            if event is not None:
                send(event, ts)
            elif probe_rate and entity == RATE and _number(value) is not None:
                # Look at the core's rate at the moment the helper reported.
                send(Tick(), ts)
                rates.append((ts, _number(value), statuses[-1][1].rate))
            i += 1
        send(Tick(), now)
        now += TICK
    return Replay(runs=runs, statuses=statuses, rates=rates)


def summary(result: Replay) -> str:
    """One line per run, for assertion messages."""
    fmt = lambda t: t.strftime("%d %H:%M") if t else "-"  # noqa: E731
    return "\n".join(
        f"on {fmt(r.on)} [{r.reason}] ended {fmt(r.shower_ended)} "
        f"alerts {[fmt(a) for a in r.alerts]} off {fmt(r.off)} ({r.off_decision})"
        for r in result.runs
    ) or "no runs"
