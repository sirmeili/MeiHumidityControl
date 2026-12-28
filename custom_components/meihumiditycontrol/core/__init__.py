"""The decision core: every behaviour rule and the rate, with no Home Assistant imports.

One entry point: ``step(state, event, now, tuning, config)`` returns
``(new_state, actions, status)``. Start from ``initial_state()``.
"""

from .engine import State, initial_state, step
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

__all__ = [
    "Alert",
    "Config",
    "FanOff",
    "FanOn",
    "HumiditySample",
    "PauseChanged",
    "ReferenceSample",
    "State",
    "Status",
    "Tick",
    "Tuning",
    "initial_state",
    "step",
]
