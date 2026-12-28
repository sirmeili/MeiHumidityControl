"""The setup and options forms for a Humidity control helper, and their checks."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from .const import (
    CONF_FAN,
    CONF_HUMIDITY_SENSOR,
    CONF_NAME,
    CONF_PAUSE_ENTITIES,
    CONF_REFERENCE,
    DOMAIN,
    PAUSE_DOMAINS,
    settings_of,
)


def _humidity_sensor_selector() -> selector.EntitySelector:
    return selector.EntitySelector(
        selector.EntitySelectorConfig(domain="sensor", device_class=SensorDeviceClass.HUMIDITY)
    )


# Everything but the name: the fields the options form can change too.
SETTINGS_FIELDS = {
    vol.Required(CONF_HUMIDITY_SENSOR): _humidity_sensor_selector(),
    vol.Required(CONF_FAN): selector.EntitySelector(
        selector.EntitySelectorConfig(domain=["fan", "switch"])
    ),
    vol.Optional(CONF_REFERENCE): _humidity_sensor_selector(),
    vol.Optional(CONF_PAUSE_ENTITIES): selector.EntitySelector(
        selector.EntitySelectorConfig(domain=PAUSE_DOMAINS, multiple=True)
    ),
}

USER_SCHEMA = vol.Schema({vol.Required(CONF_NAME): selector.TextSelector(), **SETTINGS_FIELDS})
OPTIONS_SCHEMA = vol.Schema(SETTINGS_FIELDS)


def _check(
    hass: HomeAssistant, settings: dict[str, Any], entry_id: str | None = None
) -> dict[str, str]:
    """The form's errors for `settings`, by field; `entry_id` is the helper being changed."""
    errors: dict[str, str] = {}
    if settings.get(CONF_REFERENCE) == settings[CONF_HUMIDITY_SENSOR]:
        errors[CONF_REFERENCE] = "same_as_humidity_sensor"
    for other in hass.config_entries.async_entries(DOMAIN):
        if other.entry_id != entry_id and settings_of(other).get(CONF_FAN) == settings[CONF_FAN]:
            errors[CONF_FAN] = "fan_in_use"
    return errors


class HumidityControlConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add a Humidity control helper: a name, a humidity sensor and a fan, and
    optionally a reference and pause entities."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(self.hass, user_input)
            if not errors:
                return self.async_create_entry(title=user_input[CONF_NAME], data=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(USER_SCHEMA, user_input),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> HumidityControlOptionsFlow:
        return HumidityControlOptionsFlow()


class HumidityControlOptionsFlow(OptionsFlowWithReload):
    """Configure: change any setting but the name. Saving reloads the helper,
    which resumes its run from the saved state."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(self.hass, user_input, self.config_entry.entry_id)
            if not errors:
                # Every field is written, so a cleared optional field overrides
                # the setup form's answer.
                return self.async_create_entry(
                    data={
                        **user_input,
                        CONF_REFERENCE: user_input.get(CONF_REFERENCE),
                        CONF_PAUSE_ENTITIES: user_input.get(CONF_PAUSE_ENTITIES, []),
                    }
                )
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                OPTIONS_SCHEMA, user_input or settings_of(self.config_entry)
            ),
            errors=errors,
        )
