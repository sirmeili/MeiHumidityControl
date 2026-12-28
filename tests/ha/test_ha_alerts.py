"""Seam 2: alerts reach the alert targets and the event bus, and replies act on
the run they were sent for."""

from __future__ import annotations

from homeassistant.core import HomeAssistant
from pytest_homeassistant.common import MockConfigEntry, async_capture_events, async_mock_service

from .conftest import DOMAIN, HUMIDITY, STATUS, Clock, set_humidity

PHONE = "notify.mobile_app_pixel"
CHAT = "notify.family_chat"  # a notify entity


async def add_helper_with_targets(hass: HomeAssistant, targets: list[str]) -> MockConfigEntry:
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Master Bath",
        data={"name": "Master Bath", "humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"},
        options={"alert_targets": targets},
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def not_clearing(hass: HomeAssistant, clock: Clock, targets: list[str]):
    """A shower that stays at 82% after its 85% peak, up to a minute before the alert."""
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper_with_targets(hass, targets)
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    set_humidity(hass, 82)  # 2% below the peak: the shower ended
    await clock.advance(44)
    assert hass.states.get(STATUS).state == "shower"
    return entry


async def test_a_mobile_app_target_gets_the_alert_with_turn_off_and_keep_going(
    hass: HomeAssistant, clock: Clock
) -> None:
    phone = async_mock_service(hass, "notify", "mobile_app_pixel")
    await not_clearing(hass, clock, [PHONE])
    assert phone == []

    await clock.advance(2)

    assert hass.states.get(STATUS).state == "not_clearing"
    [call] = phone
    assert call.data["message"] == (
        "Master Bath fan: still 82% 45 min after the shower. Fan stays on up to 60 min more."
    )
    assert [a["title"] for a in call.data["data"]["actions"]] == ["Turn off", "Keep going"]


async def test_other_targets_get_the_text_only(hass: HomeAssistant, clock: Clock) -> None:
    hass.states.async_set(CHAT, "unknown")
    send_message = async_mock_service(hass, "notify", "send_message")
    legacy = async_mock_service(hass, "notify", "family_email")
    await not_clearing(hass, clock, [CHAT, "notify.family_email"])

    await clock.advance(2)

    text = "Master Bath fan: still 82% 45 min after the shower. Fan stays on up to 60 min more."
    [entity_call] = send_message
    assert entity_call.data["entity_id"] == CHAT
    assert entity_call.data["message"] == text
    [legacy_call] = legacy
    assert legacy_call.data["message"] == text
    assert "data" not in legacy_call.data


async def test_the_alert_event_fires_on_every_alert_even_with_no_targets(
    hass: HomeAssistant, clock: Clock
) -> None:
    events = async_capture_events(hass, "meihumiditycontrol_alert")
    entry = await not_clearing(hass, clock, [])

    await clock.advance(2)

    [event] = events
    assert event.data["entry_id"] == entry.entry_id
    assert event.data["name"] == "Master Bath"
    assert event.data["humidity"] == 82
    assert event.data["message"].startswith("Master Bath fan: still 82%")


async def alert_actions(hass: HomeAssistant, clock: Clock) -> dict[str, str]:
    """Get to the alert on the phone; its button actions by title."""
    phone = async_mock_service(hass, "notify", "mobile_app_pixel")
    await not_clearing(hass, clock, [PHONE])
    await clock.advance(2)
    [call] = phone
    return {a["title"]: a["action"] for a in call.data["data"]["actions"]}


async def tap(hass: HomeAssistant, action: str) -> None:
    hass.bus.async_fire("mobile_app_notification_action", {"action": action})
    await hass.async_block_till_done()


async def test_turn_off_on_the_alert_stops_the_run(hass: HomeAssistant, clock: Clock) -> None:
    turn_off = async_mock_service(hass, "fan", "turn_off")
    actions = await alert_actions(hass, clock)

    await tap(hass, actions["Turn off"])

    assert hass.states.get(STATUS).state == "idle"
    assert [call.data["entity_id"] for call in turn_off] == ["fan.bath_fan"]


async def test_keep_going_on_the_alert_extends_the_run(hass: HomeAssistant, clock: Clock) -> None:
    actions = await alert_actions(hass, clock)

    await tap(hass, actions["Keep going"])

    status = hass.states.get(STATUS)
    assert status.state == "not_clearing"
    assert status.attributes["last_decision"] == "Extended by 15 min"


async def test_a_tap_after_its_run_ended_does_nothing(hass: HomeAssistant, clock: Clock) -> None:
    turn_off = async_mock_service(hass, "fan", "turn_off")
    actions = await alert_actions(hass, clock)
    await tap(hass, actions["Turn off"])
    hass.states.async_set("fan.bath_fan", "off", context=turn_off[0].context)
    await hass.async_block_till_done()
    hass.states.async_set("fan.bath_fan", "on")  # a new run: turned on by hand
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).state == "manual"

    await tap(hass, actions["Turn off"])
    await tap(hass, actions["Keep going"])

    status = hass.states.get(STATUS)
    assert status.state == "manual"
    assert status.attributes["last_decision"] == "On: turned on by hand"
    assert len(turn_off) == 1  # only the first tap's


async def test_another_helpers_tap_does_nothing(hass: HomeAssistant, clock: Clock) -> None:
    actions = await alert_actions(hass, clock)

    await tap(hass, actions["Turn off"].replace("_STOP_", "_STOP_other"))
    await tap(hass, "SOME_OTHER_ACTION")

    assert hass.states.get(STATUS).state == "not_clearing"


async def test_a_cap_alert_during_a_humidity_outage_says_humidity_unknown(
    hass: HomeAssistant, clock: Clock
) -> None:
    phone = async_mock_service(hass, "notify", "mobile_app_pixel")
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper_with_targets(hass, [PHONE])
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    set_humidity(hass, "unavailable")  # the sensor drops out with the water still running

    await clock.advance(180)

    [call] = phone
    assert call.data["message"] == (
        "Master Bath fan: humidity unknown. Fan turned off at its 180 min limit."
    )
    assert "data" not in call.data  # the run is over: no buttons to act on it
    assert len(turn_off) == 1
