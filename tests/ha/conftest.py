"""Fixtures for the Home Assistant tests (seam 2): a test instance with a
humidity sensor and a fan, and a Humidity control helper set up on them."""

from __future__ import annotations

from datetime import timedelta

import pytest
from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import MockConfigEntry, async_fire_time_changed

DOMAIN = "meihumiditycontrol"
HUMIDITY = "sensor.bath_humidity"
STATUS = "sensor.master_bath_status"
RATE = "sensor.master_bath_humidity_rate"


def set_humidity(hass: HomeAssistant, value: str | float) -> None:
    hass.states.async_set(
        HUMIDITY, str(value), {"device_class": "humidity", "unit_of_measurement": "%"}
    )


async def add_helper(
    hass: HomeAssistant, fan: str = "fan.bath_fan", **settings
) -> MockConfigEntry:
    """Add a Master Bath helper on the bath humidity sensor and `fan`, plus any
    other setup form answers in `settings` (e.g. reference=...)."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Master Bath",
        data={"name": "Master Bath", "humidity_sensor": HUMIDITY, "fan": fan, **settings},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def open_configure(hass: HomeAssistant, entry: MockConfigEntry, step: str):
    """Open the helper's Configure and pick `step` from its menu; returns the form."""
    menu = await hass.config_entries.options.async_init(entry.entry_id)
    return await hass.config_entries.options.async_configure(
        menu["flow_id"], {"next_step_id": step}
    )


def suggested(result) -> dict:
    """The values the form opens with."""
    return {
        str(key): (key.description or {}).get("suggested_value")
        for key in result["data_schema"].schema
    }


class Clock:
    """Moves Home Assistant's time on, firing the time listeners (the 30-s tick)
    every 30 seconds on the way."""

    def __init__(self, hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
        self.hass = hass
        self.freezer = freezer

    async def advance(self, minutes: float) -> None:
        for _ in range(round(minutes * 2)):
            self.freezer.tick(timedelta(seconds=30))
            async_fire_time_changed(self.hass)
            await self.hass.async_block_till_done()


@pytest.fixture
def clock(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> Clock:
    return Clock(hass, freezer)
