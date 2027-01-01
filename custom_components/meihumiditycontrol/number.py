"""The manual run time: the one tuning value that is an entity (ADR 0002)."""

from __future__ import annotations

from dataclasses import replace

from homeassistant.components.number import NumberEntity, NumberMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .controller import Controller
from .entity import HumidityControlEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    controller: Controller = entry.runtime_data
    async_add_entities([ManualRunTime(controller)])


class ManualRunTime(HumidityControlEntity, NumberEntity):
    """How long a manual run lasts. A change goes into the next evaluation, which runs at once."""

    _attr_translation_key = "manual_run_time"
    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = NumberMode.BOX
    _attr_native_unit_of_measurement = UnitOfTime.MINUTES
    _attr_native_min_value = 1
    _attr_native_max_value = 240
    _attr_native_step = 1
    _key = "manual_run_time"

    @property
    def native_value(self) -> float:
        return self.controller.tuning.manual_run_time

    async def async_set_native_value(self, value: float) -> None:
        self.controller.set_tuning(replace(self.controller.tuning, manual_run_time=value))
