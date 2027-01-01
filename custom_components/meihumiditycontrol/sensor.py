"""The status sensor and the diagnostic rate sensor."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .controller import Controller
from .core import StatusValue
from .entity import HumidityControlEntity

async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    controller: Controller = entry.runtime_data
    async_add_entities([StatusSensor(controller), RateSensor(controller)])


class StatusSensor(HumidityControlEntity, SensorEntity):
    """What the helper is doing, with everything the card needs as attributes."""

    _attr_translation_key = "status"
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(StatusValue)
    _key = "status"
    # The run log is up to a day of runs: the recorder would store it on every update.
    _unrecorded_attributes = frozenset({"run_log"})

    @property
    def native_value(self) -> str:
        return self.controller.status.value

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        # For the card: the sensors' entity ids, whose history its graph reads, and
        # the manual run time, which labels its Run button.
        return {
            **self.controller.status.attributes,
            "humidity_sensor": self.controller.humidity_sensor,
            "reference_sensor": self.controller.reference,
            "manual_run_time": self.controller.tuning.manual_run_time,
        }


class RateSensor(HumidityControlEntity, SensorEntity):
    """The humidity rate the core computes; unknown until it has enough samples."""

    _attr_translation_key = "rate"
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_native_unit_of_measurement = "%/min"
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_suggested_display_precision = 2
    _key = "rate"

    @property
    def native_value(self) -> float | None:
        return self.controller.status.rate
