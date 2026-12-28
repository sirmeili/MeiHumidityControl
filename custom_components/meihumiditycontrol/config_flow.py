"""The setup form for a Humidity control helper."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers import selector

from .const import CONF_FAN, CONF_HUMIDITY_SENSOR, CONF_NAME, DOMAIN

USER_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_NAME): selector.TextSelector(),
        vol.Required(CONF_HUMIDITY_SENSOR): selector.EntitySelector(
            selector.EntitySelectorConfig(
                domain="sensor", device_class=SensorDeviceClass.HUMIDITY
            )
        ),
        vol.Required(CONF_FAN): selector.EntitySelector(
            selector.EntitySelectorConfig(domain=["fan", "switch"])
        ),
    }
)


class HumidityControlConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add a Humidity control helper: a name, a humidity sensor and a fan."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title=user_input[CONF_NAME], data=user_input)
        return self.async_show_form(step_id="user", data_schema=USER_SCHEMA)
