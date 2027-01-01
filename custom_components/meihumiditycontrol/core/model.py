"""The values that go in and out of the decision core's step."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any


@dataclass(frozen=True)
class Tuning:
    """Tuning values, set in the tuning form under Configure (the manual run time is a
    number entity). Passed in with every step.

    Percentages are relative humidity points, rates are %/min, times are minutes.
    """

    fast_rise_rate: float = 0.8
    hard_limit: float = 80
    above_reference_to_start: float = 10
    reference_rise_rate: float = 0.3
    above_reference_to_stop: float = 5
    rise_to_shower: float = 5
    drop_from_peak: float = 5
    settled_rate: float = 0.15
    settled_for: float = 3
    minimum_run_time: float = 10
    alert_after_shower: float = 45
    extra_run_time_after_alert: float = 60
    never_run_longer_than: float = 180
    give_up_after: float = 20
    must_drop_by: float = 2
    manual_run_time: float = 20


@dataclass(frozen=True)
class Config:
    """What the helper was set up with. Passed in with every step."""

    has_reference: bool = False
    reference_name: str = "the reference"
    # Friendly names of the pause entities, for the status; an entity left out is
    # named by its entity id.
    pause_names: dict[str, str] = field(default_factory=dict)


# -- input events --------------------------------------------------------------


@dataclass(frozen=True)
class HumiditySample:
    """The bathroom humidity sensor reported a new reading; None while it is unavailable."""

    value: float | None


@dataclass(frozen=True)
class ReferenceSample:
    """The reference sensor reported a new reading; None while it is unavailable."""

    value: float | None


@dataclass(frozen=True)
class PauseChanged:
    """A pause entity turned on or off. The reference is paused while any is on."""

    entity_id: str
    on: bool


@dataclass(frozen=True)
class FanChanged:
    """The fan turned on or off. `by_helper` is True when the helper's own action caused it."""

    on: bool
    by_helper: bool


@dataclass(frozen=True)
class RunPressed:
    """The Run button: start a manual run."""


@dataclass(frozen=True)
class ExtendPressed:
    """The +15 min button, or Keep going on the alert.

    `run_id` is set for Keep going: the run the alert was sent for. If that run
    is no longer the current one, the press does nothing."""

    run_id: int | None = None


@dataclass(frozen=True)
class StopPressed:
    """The Stop button, or Turn off on the alert.

    `run_id` is set for Turn off: the run the alert was sent for. If that run
    is no longer the current one, the press does nothing."""

    run_id: int | None = None


@dataclass(frozen=True)
class AutomaticControlChanged:
    """The Automatic control switch changed. `fan_on` is the fan's state at that moment."""

    on: bool
    fan_on: bool


@dataclass(frozen=True)
class TuningChanged:
    """A tuning value changed; the new values come with this step, as with every step."""


@dataclass(frozen=True)
class Started:
    """The helper started: after a Home Assistant restart, a reload or a settings change.

    Send it once, after loading the saved state. `fan_on` is the fan's state now,
    None while the fan is unavailable.
    """

    fan_on: bool | None


@dataclass(frozen=True)
class Tick:
    """The 30-second tick."""


# -- actions -------------------------------------------------------------------


@dataclass(frozen=True)
class FanOn:
    pass


@dataclass(frozen=True)
class FanOff:
    pass


@dataclass(frozen=True)
class Alert:
    """Send the alert: a shower run is not clearing.

    `minutes_since_shower_ended` is None when the shower never ended (the overall
    cap reached with the water still running). `minutes_more` is how long the fan
    may stay on after this alert (0 when the run ends with it). `humidity` is None
    when the humidity sensor is unavailable (the overall cap reached during an outage).
    `run_id` names the run it is about; replies to the alert carry it back.
    """

    humidity: float | None
    minutes_since_shower_ended: float | None
    minutes_more: float
    run_id: int = 0


# -- status --------------------------------------------------------------------


class StatusValue(StrEnum):
    """The status entity's values."""

    IDLE = "idle"
    MANUAL = "manual"
    SHOWER = "shower"
    HUMID = "humid"
    NOT_CLEARING = "not_clearing"
    HANDS_OFF = "hands_off"


@dataclass(frozen=True)
class Status:
    """The status entity's value and attributes, plus the rate for its own sensor."""

    value: StatusValue
    attributes: dict[str, Any] = field(default_factory=dict)
    rate: float | None = None
