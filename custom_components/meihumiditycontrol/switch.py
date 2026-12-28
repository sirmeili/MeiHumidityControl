"""The Automatic control switch: off is hands off.

It shows the core's state (status ``hands_off``), which the core saves with the
rest of its state, so it needs no restore of its own across restarts.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .controller import Controller
from .core import AutomaticControlChanged
from .entity import HumidityControlEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    controller: Controller = entry.runtime_data
    async_add_entities([AutomaticControlSwitch(controller)])


class AutomaticControlSwitch(HumidityControlEntity, SwitchEntity):
    """Whether the helper manages the fan at all."""

    _attr_translation_key = "automatic_control"
    _key = "automatic_control"

    @property
    def is_on(self) -> bool:
        return self.controller.hands_off is False

    async def async_turn_on(self, **kwargs: Any) -> None:
        self._set(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        self._set(False)

    def _set(self, on: bool) -> None:
        self.controller.send(
            AutomaticControlChanged(on=on, fan_on=self.controller.fan_on is True)
        )
