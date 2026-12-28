"""A synthetic bathroom that drives the decision core through its step only.

Tests see what a controller would see: the actions each step returns and the
latest status. They never look inside the saved state.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Callable

from custom_components.meihumiditycontrol.core import (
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
    StopPressed,
    Tick,
    Tuning,
    dump_state,
    initial_state,
    load_state,
    step,
)

T0 = datetime(2026, 12, 18, 10, 0, tzinfo=timezone.utc)
TICK = 30  # seconds


class Bathroom:
    def __init__(self, tuning: Tuning | None = None, config: Config | None = None):
        self.tuning = tuning or Tuning()
        self.config = config or Config()
        self.state = initial_state()
        self.now = T0
        self.status = None
        self.log: list[tuple[float, object]] = []  # (minutes since T0, action)
        self.statuses: list[tuple[float, object]] = []
        self._last_humidity: float | None = None
        self.fan_on = False  # the fan as the room sees it: the helper's actions and hands

    # -- inputs ---------------------------------------------------------------

    def send(self, event) -> list:
        self.state, actions, self.status = step(
            self.state, event, self.now, self.tuning, self.config
        )
        for action in actions:
            self.log.append((self.minutes, action))
            if isinstance(action, FanOn):
                self.fan_on = True
            elif isinstance(action, FanOff):
                self.fan_on = False
        self.statuses.append((self.minutes, self.status))
        return actions

    def humidity(self, value: float) -> list:
        self._last_humidity = value
        return self.send(HumiditySample(value))

    def reference(self, value: float | None) -> list:
        return self.send(ReferenceSample(value))

    def pause(self, entity_id: str, on: bool) -> list:
        return self.send(PauseChanged(entity_id, on))

    def fan_turned_on(self) -> list:
        """Someone else turned the fan on: wall switch, dashboard, voice."""
        self.fan_on = True
        return self.send(FanChanged(on=True, by_helper=False))

    def fan_turned_off(self) -> list:
        """Someone else turned the fan off."""
        self.fan_on = False
        return self.send(FanChanged(on=False, by_helper=False))

    def fan_echo(self) -> list:
        """The fan reporting the state the helper just switched it to."""
        return self.send(FanChanged(on=self.fan_on, by_helper=True))

    def fan_unavailable(self) -> list:
        return self.send(FanChanged(on=None, by_helper=False))

    def fan_returned(self, on: bool) -> list:
        """The fan is back, in the state given (whatever happened while it was gone)."""
        self.fan_on = on
        return self.send(FanChanged(on=on, by_helper=False))

    def press_run(self) -> list:
        return self.send(RunPressed())

    def press_extend(self) -> list:
        return self.send(ExtendPressed())

    def press_stop(self) -> list:
        return self.send(StopPressed())

    def automatic_control(self, on: bool) -> list:
        return self.send(AutomaticControlChanged(on=on, fan_on=self.fan_on))

    def tick(self) -> list:
        return self.send(Tick())

    def restart(self, down_for: float = 0, saved: bool = True) -> list:
        """Home Assistant restarts: the state is saved as the controller stores it
        (JSON), the helper is down for `down_for` minutes, then a fresh step continues
        from the loaded state. With `saved=False` nothing was saved. The fan keeps the
        state it was in."""
        stored = json.loads(json.dumps(dump_state(self.state))) if saved else None
        self.state = load_state(stored)
        self._last_humidity = None
        self.wait(down_for * 60)
        return self.send(Started(fan_on=self.fan_on))

    def ticks(self, minutes: float) -> None:
        """Run for `minutes` in 30-second steps with no humidity reading at all."""
        for _ in range(round(minutes * 60 / TICK)):
            self.wait(TICK)
            self.tick()

    def wait(self, seconds: float) -> None:
        self.now += timedelta(seconds=seconds)

    def play(self, minutes: float, series: Callable[[float], float] | float) -> None:
        """Run for `minutes` in 30-second steps.

        `series` gives the humidity at a time (minutes since this call starts),
        or is a constant. Like a sensor that reports on change, a sample is only
        sent when the reading changes; the 30-second tick follows each step.
        """
        fn = series if callable(series) else (lambda _t: series)
        steps = round(minutes * 60 / TICK)
        for i in range(steps):
            self.wait(TICK)
            value = round(fn((i + 1) * TICK / 60), 1)
            if value != self._last_humidity:
                self.humidity(value)
            self.tick()

    # -- outputs --------------------------------------------------------------

    @property
    def minutes(self) -> float:
        return (self.now - T0).total_seconds() / 60

    def actions(self) -> list:
        return [a for _, a in self.log]

    def times_of(self, action_type) -> list[float]:
        return [t for t, a in self.log if isinstance(a, action_type)]


def ramp(start: float, per_minute: float, top: float | None = None):
    """Humidity climbing at `per_minute`, optionally levelling off at `top`."""

    def fn(t: float) -> float:
        v = start + per_minute * t
        return min(v, top) if top is not None else v

    return fn
