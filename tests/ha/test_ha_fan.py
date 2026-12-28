"""Seam 2: the controller runs the fan through the decision core."""

import logging

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import async_mock_service

from .conftest import STATUS, Clock, add_helper, set_humidity


@pytest.mark.parametrize("fan", ["fan.bath_fan", "switch.bath_fan"])
async def test_a_humid_room_turns_the_fan_on_and_a_clear_one_turns_it_off(
    hass: HomeAssistant, clock: Clock, fan: str
) -> None:
    domain = fan.split(".")[0]
    set_humidity(hass, 55)
    hass.states.async_set(fan, "off")
    await add_helper(hass, fan=fan)
    # Mock after setup: the helper's own switch platform sets up Home Assistant's
    # switch component, whose real services would replace earlier mocks.
    turn_on = async_mock_service(hass, domain, "turn_on")
    turn_off = async_mock_service(hass, domain, "turn_off")

    set_humidity(hass, 85)  # a shower: the 30-s tick sees the rise and the hard limit hold
    await clock.advance(5)

    assert hass.states.get(STATUS).state == "shower"
    assert [call.data["entity_id"] for call in turn_on] == [fan]
    hass.states.async_set(fan, "on", context=turn_on[0].context)  # the fan follows
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).state == "shower"

    set_humidity(hass, 70)  # down from the 85% peak, then flat: settled
    await clock.advance(20)

    assert hass.states.get(STATUS).state == "idle"
    assert [call.data["entity_id"] for call in turn_off] == [fan]


async def test_turning_the_fan_on_by_hand_starts_a_manual_run(
    hass: HomeAssistant, clock: Clock
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)

    hass.states.async_set("fan.bath_fan", "on")
    await hass.async_block_till_done()

    assert hass.states.get(STATUS).state == "manual"


async def test_an_unavailable_fan_is_turned_on_when_it_returns(
    hass: HomeAssistant, clock: Clock, caplog: pytest.LogCaptureFixture
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)
    hass.states.async_set("fan.bath_fan", "unavailable")

    with caplog.at_level(logging.WARNING):
        set_humidity(hass, 85)
        await clock.advance(5)

    assert hass.states.get(STATUS).state == "shower"
    assert turn_on == []
    assert "fan.bath_fan is unavailable; it will be turned on when it returns" in caplog.text

    hass.states.async_set("fan.bath_fan", "off")
    await hass.async_block_till_done()

    assert [call.data["entity_id"] for call in turn_on] == ["fan.bath_fan"]
