"""meiHumidityControl: runs a bathroom vent fan from its humidity.

Home Assistant is imported inside the functions here, not at module level:
importing the decision core (``.core``) runs this file first, and the core's
tests run without Home Assistant installed.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from homeassistant.config_entries import ConfigEntry
    from homeassistant.core import HomeAssistant

PLATFORMS = ["button", "number", "sensor", "switch"]


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Serve the dashboard card and load it on every dashboard (once, not per helper)."""
    from .card import async_register_card

    await async_register_card(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Start the helper's controller, then its entities."""
    from .controller import Controller

    _remove_old_number_entities(hass, entry)
    controller = Controller(hass, entry)
    await controller.async_start()
    entry.runtime_data = controller
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


def _remove_old_number_entities(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Remove the number entities the tuning form's values had up to version 0.4.0.

    Done at every start, not in a one-time migration: going back to 0.4.0 and
    upgrading again would otherwise leave them behind as unavailable."""
    from homeassistant.helpers import entity_registry as er

    from .const import DOMAIN
    from .tuning_form import TUNING_GROUPS

    registry = er.async_get(hass)
    for tuning_fields in TUNING_GROUPS.values():
        for field in tuning_fields:
            unique_id = f"{entry.entry_id}_{field.key}"
            if entity_id := registry.async_get_entity_id("number", DOMAIN, unique_id):
                registry.async_remove(entity_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Stop the entities, then the controller (which finishes saving)."""
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
    return unloaded


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Delete the helper's saved state along with the helper."""
    from .controller import async_remove_saved_state

    await async_remove_saved_state(hass, entry)
