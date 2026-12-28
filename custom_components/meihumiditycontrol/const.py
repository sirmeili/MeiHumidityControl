"""Constants shared by the Home Assistant side of the integration."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from homeassistant.config_entries import ConfigEntry

DOMAIN = "meihumiditycontrol"

CONF_NAME = "name"
CONF_HUMIDITY_SENSOR = "humidity_sensor"
CONF_FAN = "fan"
CONF_REFERENCE = "reference"
CONF_PAUSE_ENTITIES = "pause_entities"

PAUSE_DOMAINS = ["switch", "fan", "binary_sensor", "input_boolean"]

TICK_SECONDS = 30


def settings_of(entry: ConfigEntry) -> dict[str, Any]:
    """A helper's settings: the setup form's answers, overridden by the options form's."""
    return {**entry.data, **entry.options}
