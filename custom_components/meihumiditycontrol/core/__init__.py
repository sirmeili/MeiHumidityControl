"""The decision core: every behaviour rule and the rate, with no Home Assistant imports.

One entry point: ``step(state, event, now, tuning, config)`` returns
``(new_state, actions, status)``. Start from ``load_state(saved)`` (``saved`` is
what ``dump_state`` returned last time, or None), then send ``Started``.
"""

from .engine import State, dump_state, initial_state, load_state, step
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
    TuningChanged,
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
    "Started",
    "State",
    "Status",
    "StatusValue",
    "StopPressed",
    "Tick",
    "Tuning",
    "TuningChanged",
    "dump_state",
    "initial_state",
    "load_state",
    "step",
]
