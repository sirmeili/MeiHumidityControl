"""Seam 2: the Status sensor shows the run log as `run_log`, kept out of the recorder,
and the log survives a reload."""

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_mock_service

from .conftest import STATUS, Clock, add_helper, set_humidity


async def a_stopped_shower_run(hass: HomeAssistant, clock: Clock):
    turn_on = async_mock_service(hass, "fan", "turn_on")
    async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    assert hass.states.get(STATUS).attributes["run_log"] == []
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    await hass.services.async_call(
        "button", "press", {"entity_id": "button.master_bath_stop"}, blocking=True
    )
    await hass.async_block_till_done()
    return entry


async def test_the_status_sensor_shows_the_run_log(hass: HomeAssistant, clock: Clock) -> None:
    await a_stopped_shower_run(hass, clock)

    [entry] = hass.states.get(STATUS).attributes["run_log"]
    assert entry["kind"] == "shower"
    assert entry["peak"] == 85
    assert entry["end_reason"] == "stopped"
    assert entry["decision"] == "Off: stopped"


async def test_the_run_log_is_not_recorded(hass: HomeAssistant, clock: Clock) -> None:
    await a_stopped_shower_run(hass, clock)

    state = hass.states.get(STATUS)
    assert "run_log" in state.state_info["unrecorded_attributes"]
    assert "last_decision" not in state.state_info["unrecorded_attributes"]


async def test_the_run_log_survives_a_reload(hass: HomeAssistant, clock: Clock) -> None:
    entry = await a_stopped_shower_run(hass, clock)
    before = hass.states.get(STATUS).attributes["run_log"]

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert hass.states.get(STATUS).attributes["run_log"] == before


async def test_a_hands_off_stretch_still_going_shows_with_no_end_and_survives_a_reload(
    hass: HomeAssistant, clock: Clock
) -> None:
    async_mock_service(hass, "fan", "turn_on")
    async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    await hass.services.async_call(
        "switch", "turn_off", {"entity_id": "switch.master_bath_automatic_control"},
        blocking=True,
    )
    await hass.async_block_till_done()

    [stretch] = hass.states.get(STATUS).attributes["run_log"]
    assert stretch["kind"] == "hands_off"
    assert stretch["start"] is not None
    assert stretch["end"] is None

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert hass.states.get(STATUS).attributes["run_log"] == [stretch]
