"""Seam 2: the run is saved through Home Assistant's Store and survives a reload."""

from typing import Any

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_mock_service

from custom_components.meihumiditycontrol.core import Config, Started, Tuning, load_state, step
from homeassistant.util import dt as dt_util

from .conftest import DOMAIN, STATUS, Clock, add_helper, set_humidity


async def start_a_shower_run(hass: HomeAssistant, clock: Clock) -> list:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).state == "shower"
    return entry, turn_on


async def test_a_run_survives_a_reload_of_the_helper(hass: HomeAssistant, clock: Clock) -> None:
    entry, turn_on = await start_a_shower_run(hass, clock)
    before = hass.states.get(STATUS).attributes

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    after = hass.states.get(STATUS)
    assert after.state == "shower"
    for name in ("reason", "started_at", "fan_on_at", "start_humidity", "peak_humidity"):
        assert after.attributes[name] == before[name]
    assert len(turn_on) == 1  # the fan was already on: no second call


async def test_the_state_is_saved_as_it_changes_not_only_on_unload(
    hass: HomeAssistant, clock: Clock, hass_storage: dict[str, Any]
) -> None:
    entry, _ = await start_a_shower_run(hass, clock)

    saved = hass_storage[f"{DOMAIN}.{entry.entry_id}"]["data"]

    # What a Home Assistant that stopped right now would resume from:
    _, _, status = step(
        load_state(saved), Started(fan_on=True), dt_util.utcnow(), Tuning(), Config()
    )
    assert status.value == "shower"
    assert status.attributes["started_at"] == hass.states.get(STATUS).attributes["started_at"]


async def test_an_idle_helper_does_not_save_on_every_tick(
    hass: HomeAssistant, clock: Clock, hass_storage: dict[str, Any]
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    await clock.advance(5)  # the rate is known by now
    key = f"{DOMAIN}.{entry.entry_id}"
    assert key in hass_storage
    del hass_storage[key]

    await clock.advance(10)  # idle, the humidity steady

    assert hass.states.get(STATUS).state == "idle"
    assert key not in hass_storage
