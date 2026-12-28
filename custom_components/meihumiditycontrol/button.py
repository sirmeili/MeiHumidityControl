"""The Run, Extend (+15 min) and Stop buttons."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .controller import Controller
from .core import ExtendPressed, RunPressed, StopPressed
from .entity import HumidityControlEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    controller: Controller = entry.runtime_data
    async_add_entities(
        [RunButton(controller), ExtendButton(controller), StopButton(controller)]
    )


class _AutomaticOnlyButton(HumidityControlEntity, ButtonEntity):
    """Unavailable while hands off: the helper would not finish what it started."""

    @property
    def available(self) -> bool:
        return not self.controller.hands_off


class RunButton(_AutomaticOnlyButton):
    """Starts a manual run for the manual run time."""

    _attr_translation_key = "run"
    _key = "run"

    async def async_press(self) -> None:
        self.controller.send(RunPressed())


class ExtendButton(_AutomaticOnlyButton):
    """+15 min: pushes back the limit that would next end or alert the run."""

    _attr_translation_key = "extend"
    _key = "extend"

    async def async_press(self) -> None:
        self.controller.send(ExtendPressed())


class StopButton(HumidityControlEntity, ButtonEntity):
    """Ends the run and turns the fan off; works while hands off too."""

    _attr_translation_key = "stop"
    _key = "stop"

    async def async_press(self) -> None:
        self.controller.send(StopPressed())
