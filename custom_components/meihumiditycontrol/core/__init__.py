"""The decision core: every behaviour rule and the rate, with no Home Assistant imports.

One entry point: ``step(state, event, now, tuning, config)`` returns
``(new_state, actions, status)``. Start from ``initial_state()``.
"""

from .engine import State, initial_state, step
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
    Status,
    StopPressed,
    Tick,
    Tuning,
)

__all__ = [
    "Alert",
    "AutomaticControlChanged",
    "Config",
    "ExtendPressed",
    "FanChanged",
    "FanOff",
    "FanOn",
    "HumiditySample",
    "PauseChanged",
    "ReferenceSample",
    "RunPressed",
    "State",
    "Status",
    "StopPressed",
    "Tick",
    "Tuning",
    "initial_state",
    "step",
]
