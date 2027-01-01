"""The tuning form under Configure: every tuning value, in collapsible groups."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

import voluptuous as vol

from homeassistant.const import PERCENTAGE, UnitOfTime
from homeassistant.data_entry_flow import section
from homeassistant.helpers import selector

from .core import Tuning

RATE = "%/min"


@dataclass(frozen=True)
class TuningField:
    """A tuning value's form field; `key` is the core's Tuning field."""

    key: str
    unit: str
    minimum: float
    maximum: float
    step: float

    @property
    def selector(self) -> selector.NumberSelector:
        return selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=self.minimum,
                max=self.maximum,
                step=self.step,
                unit_of_measurement=self.unit,
                mode=selector.NumberSelectorMode.BOX,
            )
        )


TUNING_GROUPS = {
    "starting": [
        TuningField("fast_rise_rate", RATE, 0.1, 5, 0.05),
        TuningField("hard_limit", PERCENTAGE, 50, 100, 1),
        TuningField("above_reference_to_start", PERCENTAGE, 1, 40, 0.5),
        TuningField("reference_rise_rate", RATE, 0, 5, 0.05),
        TuningField("rise_to_shower", PERCENTAGE, 1, 30, 0.5),
    ],
    "stopping": [
        TuningField("above_reference_to_stop", PERCENTAGE, 0, 30, 0.5),
        TuningField("drop_from_peak", PERCENTAGE, 1, 30, 0.5),
        TuningField("settled_rate", RATE, 0.01, 2, 0.01),
        TuningField("settled_for", UnitOfTime.MINUTES, 0.5, 30, 0.5),
        TuningField("minimum_run_time", UnitOfTime.MINUTES, 0, 120, 1),
    ],
    "limits_and_alerts": [
        TuningField("alert_after_shower", UnitOfTime.MINUTES, 5, 240, 1),
        TuningField("extra_run_time_after_alert", UnitOfTime.MINUTES, 0, 240, 1),
        TuningField("never_run_longer_than", UnitOfTime.MINUTES, 10, 720, 1),
        TuningField("give_up_after", UnitOfTime.MINUTES, 5, 240, 1),
        TuningField("must_drop_by", PERCENTAGE, 0, 20, 0.5),
    ],
    "manual_runs": [
        TuningField("manual_run_time", UnitOfTime.MINUTES, 1, 240, 1),
    ],
}

TUNING_SCHEMA = vol.Schema(
    {
        vol.Required(group): section(
            vol.Schema({vol.Required(field.key): field.selector for field in tuning_fields}),
            {"collapsed": True},
        )
        for group, tuning_fields in TUNING_GROUPS.items()
    }
)


def form_values(tuning: Tuning) -> dict[str, dict[str, float]]:
    """`tuning` as the form holds it: the values by group."""
    values = asdict(tuning)
    return {
        group: {field.key: values[field.key] for field in tuning_fields}
        for group, tuning_fields in TUNING_GROUPS.items()
    }


def tuning_from_form(user_input: dict[str, dict[str, Any]]) -> Tuning:
    """The tuning a submitted form asks for."""
    return Tuning(**{key: value for group in user_input.values() for key, value in group.items()})
