"""The tuning values: one config number entity each, changed live."""

from __future__ import annotations

from dataclasses import dataclass

from homeassistant.components.number import NumberEntity, NumberMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .controller import Controller
from .entity import HumidityControlEntity

RATE = "%/min"


@dataclass(frozen=True)
class TuningNumber:
    """A tuning value's number entity; `key` is the core's Tuning field."""

    key: str
    unit: str
    minimum: float
    maximum: float
    step: float


TUNING_NUMBERS = [
    TuningNumber("fast_rise_rate", RATE, 0.1, 5, 0.05),
    TuningNumber("hard_limit", PERCENTAGE, 50, 100, 1),
    TuningNumber("above_reference_to_start", PERCENTAGE, 1, 40, 0.5),
    TuningNumber("reference_rise_rate", RATE, 0, 5, 0.05),
    TuningNumber("above_reference_to_stop", PERCENTAGE, 0, 30, 0.5),
    TuningNumber("rise_to_shower", PERCENTAGE, 1, 30, 0.5),
    TuningNumber("drop_from_peak", PERCENTAGE, 1, 30, 0.5),
    TuningNumber("settled_rate", RATE, 0.01, 2, 0.01),
    TuningNumber("settled_for", UnitOfTime.MINUTES, 0.5, 30, 0.5),
    TuningNumber("minimum_run_time", UnitOfTime.MINUTES, 0, 120, 1),
    TuningNumber("alert_after_shower", UnitOfTime.MINUTES, 5, 240, 1),
    TuningNumber("extra_run_time_after_alert", UnitOfTime.MINUTES, 0, 240, 1),
    TuningNumber("never_run_longer_than", UnitOfTime.MINUTES, 10, 720, 1),
    TuningNumber("give_up_after", UnitOfTime.MINUTES, 5, 240, 1),
    TuningNumber("must_drop_by", PERCENTAGE, 0, 20, 0.5),
    TuningNumber("manual_run_time", UnitOfTime.MINUTES, 1, 240, 1),
]


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    controller: Controller = entry.runtime_data
    async_add_entities(TuningEntity(controller, number) for number in TUNING_NUMBERS)


class TuningEntity(HumidityControlEntity, NumberEntity):
    """One tuning value. A change goes into the next evaluation, which runs at once."""

    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = NumberMode.BOX

    def __init__(self, controller: Controller, number: TuningNumber) -> None:
        self._key = number.key
        self._attr_translation_key = number.key
        self._attr_native_unit_of_measurement = number.unit
        self._attr_native_min_value = number.minimum
        self._attr_native_max_value = number.maximum
        self._attr_native_step = number.step
        super().__init__(controller)

    @property
    def native_value(self) -> float:
        return getattr(self.controller.tuning, self._key)

    async def async_set_native_value(self, value: float) -> None:
        self.controller.set_tuning(self._key, value)
