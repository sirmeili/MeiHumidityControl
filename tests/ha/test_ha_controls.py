"""Seam 2: the Run, Extend and Stop buttons and the Automatic control switch."""

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant.common import async_mock_service

from .conftest import STATUS, Clock, add_helper, set_humidity

FAN = "fan.bath_fan"
RUN = "button.master_bath_run"
EXTEND = "button.master_bath_extend"
STOP = "button.master_bath_stop"
AUTOMATIC = "switch.master_bath_automatic_control"


async def test_the_buttons_and_switch_belong_to_the_helpers_device(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    entry = await add_helper(hass)

    entities = er.async_get(hass)
    device_id = entities.async_get(STATUS).device_id
    for entity_id, key in (
        (RUN, "run"), (EXTEND, "extend"), (STOP, "stop"), (AUTOMATIC, "automatic_control")
    ):
        entity = entities.async_get(entity_id)
        assert entity.unique_id == f"{entry.entry_id}_{key}"
        assert entity.device_id == device_id


async def press(hass: HomeAssistant, button: str) -> None:
    await hass.services.async_call("button", "press", {"entity_id": button}, blocking=True)
    await hass.async_block_till_done()


async def test_run_starts_a_manual_run_and_turns_the_fan_on(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)

    await press(hass, RUN)

    assert hass.states.get(STATUS).state == "manual"
    assert [call.data["entity_id"] for call in turn_on] == [FAN]


async def test_stop_ends_the_run_and_turns_the_fan_off(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)
    await press(hass, RUN)
    hass.states.async_set(FAN, "on", context=turn_on[0].context)
    await hass.async_block_till_done()

    await press(hass, STOP)

    assert hass.states.get(STATUS).state == "idle"
    assert [call.data["entity_id"] for call in turn_off] == [FAN]


async def test_extend_keeps_a_manual_run_going_15_minutes_longer(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)
    await press(hass, RUN)
    hass.states.async_set(FAN, "on", context=turn_on[0].context)
    await hass.async_block_till_done()

    await press(hass, EXTEND)
    await clock.advance(25)  # past the 20-min manual run time

    assert hass.states.get(STATUS).state == "manual"
    assert turn_off == []

    await clock.advance(11)  # past 20 + 15

    assert hass.states.get(STATUS).state == "idle"
    assert [call.data["entity_id"] for call in turn_off] == [FAN]


async def automatic_control(hass: HomeAssistant, on: bool) -> None:
    service = "turn_on" if on else "turn_off"
    await hass.services.async_call("switch", service, {"entity_id": AUTOMATIC}, blocking=True)
    await hass.async_block_till_done()


async def test_hands_off_never_calls_the_fan(hass: HomeAssistant, clock: Clock) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)
    assert hass.states.get(AUTOMATIC).state == "on"

    await automatic_control(hass, False)
    set_humidity(hass, 85)  # a shower the helper would otherwise run the fan for
    await clock.advance(10)

    assert hass.states.get(AUTOMATIC).state == "off"
    assert hass.states.get(STATUS).state == "hands_off"
    assert turn_on == []
    assert turn_off == []


async def test_while_hands_off_run_and_extend_are_unavailable_and_stop_turns_the_fan_off(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "on")
    await add_helper(hass)
    assert hass.states.get(RUN).state != "unavailable"
    assert hass.states.get(EXTEND).state != "unavailable"

    await automatic_control(hass, False)

    assert hass.states.get(RUN).state == "unavailable"
    assert hass.states.get(EXTEND).state == "unavailable"
    assert hass.states.get(STOP).state != "unavailable"
    await press(hass, STOP)
    assert [call.data["entity_id"] for call in turn_off] == [FAN]
    assert hass.states.get(STATUS).state == "hands_off"

    await automatic_control(hass, True)

    assert hass.states.get(RUN).state != "unavailable"
    assert hass.states.get(EXTEND).state != "unavailable"


async def test_the_status_carries_the_fan_state_and_the_humidity_while_hands_off(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)
    await automatic_control(hass, False)
    assert hass.states.get(STATUS).attributes["fan_on"] is False
    assert hass.states.get(STATUS).attributes["humidity"] == 55

    hass.states.async_set(FAN, "on")  # by hand, while hands off
    set_humidity(hass, 57)
    await hass.async_block_till_done()
    status = hass.states.get(STATUS)
    assert status.attributes["fan_on"] is True
    assert status.attributes["humidity"] == 57

    hass.states.async_set(FAN, "unavailable")
    set_humidity(hass, "unavailable")
    await hass.async_block_till_done()
    status = hass.states.get(STATUS)
    assert status.attributes["fan_on"] is None
    assert status.attributes["humidity"] is None


async def test_turning_automatic_control_back_on_with_the_fan_on_starts_a_manual_run(
    hass: HomeAssistant, clock: Clock
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    await add_helper(hass)
    await automatic_control(hass, False)
    hass.states.async_set(FAN, "on")  # by hand, while hands off
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).state == "hands_off"

    await automatic_control(hass, True)

    assert hass.states.get(AUTOMATIC).state == "on"
    assert hass.states.get(STATUS).state == "manual"


async def test_hands_off_is_remembered_across_a_reload(hass: HomeAssistant, clock: Clock) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    hass.states.async_set(FAN, "off")
    entry = await add_helper(hass)
    await automatic_control(hass, False)

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    set_humidity(hass, 85)
    await clock.advance(10)

    assert hass.states.get(AUTOMATIC).state == "off"
    assert hass.states.get(STATUS).state == "hands_off"
    assert hass.states.get(RUN).state == "unavailable"
    assert turn_on == []
