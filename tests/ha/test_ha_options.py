"""Seam 2: the optional reference and pause entities, the form's checks, and
changing settings later through Configure."""

from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant.common import async_mock_service

from .conftest import DOMAIN, HUMIDITY, STATUS, Clock, add_helper, set_humidity

REFERENCE = "sensor.bedroom_humidity"
WINDOW_FAN = "switch.window_fan"


def set_reference(hass: HomeAssistant, value: str | float) -> None:
    hass.states.async_set(
        REFERENCE,
        str(value),
        {"device_class": "humidity", "unit_of_measurement": "%", "friendly_name": "Bedroom"},
    )


def fields(result) -> dict:
    return {str(key): value for key, value in result["data_schema"].schema.items()}


async def start_setup(hass: HomeAssistant):
    return await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )


async def test_the_setup_form_offers_an_optional_reference_and_pause_entities(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set(WINDOW_FAN, "on")

    result = await start_setup(hass)
    form = fields(result)
    assert form["reference"].config["domain"] == ["sensor"]
    assert form["reference"].config["device_class"] == ["humidity"]
    assert form["pause_entities"].config["domain"] == [
        "switch", "fan", "binary_sensor", "input_boolean"
    ]
    assert form["pause_entities"].config["multiple"] is True
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Master Bath",
            "humidity_sensor": HUMIDITY,
            "fan": "fan.bath_fan",
            "reference": REFERENCE,
            "pause_entities": [WINDOW_FAN, "binary_sensor.bath_window"],
        },
    )
    await hass.async_block_till_done()

    assert result["type"] is FlowResultType.CREATE_ENTRY
    status = hass.states.get(STATUS)
    assert status.attributes["reference_humidity"] == 50
    assert status.attributes["reference_paused"] is True


async def test_the_reference_and_pause_entities_are_optional(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")

    result = await start_setup(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"name": "Master Bath", "humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"},
    )
    await hass.async_block_till_done()

    assert result["type"] is FlowResultType.CREATE_ENTRY
    status = hass.states.get(STATUS)
    assert status.state == "idle"
    assert status.attributes["reference_humidity"] is None
    assert status.attributes["reference_paused"] is False


async def test_reference_readings_and_pause_entities_reach_the_status_as_they_change(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set(WINDOW_FAN, "off")
    hass.states.async_set("binary_sensor.bath_window", "off")
    await add_helper(
        hass, reference=REFERENCE, pause_entities=[WINDOW_FAN, "binary_sensor.bath_window"]
    )
    assert hass.states.get(STATUS).attributes["reference_paused"] is False

    set_reference(hass, 48)
    hass.states.async_set("binary_sensor.bath_window", "on")
    await hass.async_block_till_done()
    status = hass.states.get(STATUS)
    assert status.attributes["reference_humidity"] == 48
    assert status.attributes["reference_paused"] is True

    hass.states.async_set("binary_sensor.bath_window", "unavailable")
    set_reference(hass, "unavailable")
    await hass.async_block_till_done()
    status = hass.states.get(STATUS)
    assert status.attributes["reference_humidity"] is None
    assert status.attributes["reference_paused"] is False


async def test_the_status_names_the_pause_entities_that_are_on(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set(WINDOW_FAN, "off", {"friendly_name": "Window fan"})
    hass.states.async_set("binary_sensor.bath_window", "on", {"friendly_name": "Bath window"})
    await add_helper(
        hass, reference=REFERENCE, pause_entities=[WINDOW_FAN, "binary_sensor.bath_window"]
    )
    assert hass.states.get(STATUS).attributes["reference_paused_by"] == ["Bath window"]

    hass.states.async_set(WINDOW_FAN, "on", {"friendly_name": "Window fan"})
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).attributes["reference_paused_by"] == ["Bath window", "Window fan"]


async def test_a_humid_spell_over_the_reference_starts_a_humid_run(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass, reference=REFERENCE)

    for humidity in range(56, 66):  # a slow climb, 1%/min, to well over the bedroom
        set_humidity(hass, humidity)
        await clock.advance(1)
    await clock.advance(2)

    status = hass.states.get(STATUS)
    assert status.state == "humid"
    assert status.attributes["reason"] == "above_reference"
    assert "Bedroom" in status.attributes["last_decision"]
    assert len(turn_on) == 1


async def test_the_form_refuses_the_humidity_sensor_as_its_own_reference(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")

    result = await start_setup(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Master Bath",
            "humidity_sensor": HUMIDITY,
            "fan": "fan.bath_fan",
            "reference": HUMIDITY,
        },
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"reference": "same_as_humidity_sensor"}
    assert hass.config_entries.async_entries(DOMAIN) == []


async def test_the_form_refuses_a_fan_another_helper_already_controls(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)

    result = await start_setup(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"name": "Guest Bath", "humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"},
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"fan": "fan_in_use"}
    assert len(hass.config_entries.async_entries(DOMAIN)) == 1


def suggested(result) -> dict:
    """The values the form opens with."""
    return {
        str(key): (key.description or {}).get("suggested_value")
        for key in result["data_schema"].schema
    }


async def test_configure_changes_every_setting_but_the_name(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set(WINDOW_FAN, "on")
    entry = await add_helper(hass, reference=REFERENCE)

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    assert set(fields(result)) >= {"humidity_sensor", "fan", "reference", "pause_entities"}
    assert "name" not in fields(result)
    assert suggested(result)["humidity_sensor"] == HUMIDITY
    assert suggested(result)["fan"] == "fan.bath_fan"
    assert suggested(result)["reference"] == REFERENCE

    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan", "pause_entities": [WINDOW_FAN]},
    )
    await hass.async_block_till_done()

    assert result["type"] is FlowResultType.CREATE_ENTRY
    status = hass.states.get(STATUS)
    assert status.attributes["reference_humidity"] is None  # the reference was cleared
    assert status.attributes["reference_paused"] is True
    assert entry.title == "Master Bath"

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert suggested(result)["reference"] is None
    assert suggested(result)["pause_entities"] == [WINDOW_FAN]


async def test_saving_configure_mid_run_keeps_the_run(hass: HomeAssistant, clock: Clock) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    await hass.async_block_till_done()
    before = hass.states.get(STATUS)
    assert before.state == "shower"

    result = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan", "reference": REFERENCE},
    )
    await hass.async_block_till_done()

    after = hass.states.get(STATUS)
    assert after.state == "shower"
    for name in ("reason", "started_at", "fan_on_at", "start_humidity", "peak_humidity"):
        assert after.attributes[name] == before.attributes[name]
    assert after.attributes["reference_humidity"] == 50  # and the new reference counts
    assert len(turn_on) == 1
    assert turn_off == []


async def test_a_pause_entity_taken_out_in_configure_no_longer_pauses_the_reference(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    set_reference(hass, 50)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set(WINDOW_FAN, "on")
    entry = await add_helper(hass, reference=REFERENCE, pause_entities=[WINDOW_FAN])
    assert hass.states.get(STATUS).attributes["reference_paused"] is True

    result = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan", "reference": REFERENCE},
    )
    await hass.async_block_till_done()

    assert hass.states.get(STATUS).attributes["reference_paused"] is False


async def test_configure_refuses_what_the_setup_form_refuses(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set("fan.guest_fan", "off")
    await add_helper(hass)
    guest = await add_helper(hass, fan="fan.guest_fan")

    result = await hass.config_entries.options.async_init(guest.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan", "reference": HUMIDITY},
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {
        "fan": "fan_in_use", "reference": "same_as_humidity_sensor"
    }

    # Its own fan is not "used by another helper".
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"humidity_sensor": HUMIDITY, "fan": "fan.guest_fan"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY


# -- alert targets ------------------------------------------------------------------

PHONE = "notify.mobile_app_pixel"
CHAT = "notify.family_chat"  # a notify entity


def target_choices(result) -> list[str]:
    return [option["value"] for option in fields(result)["alert_targets"].config["options"]]


async def test_the_setup_form_offers_notify_entities_and_mobile_app_services_as_targets(
    hass: HomeAssistant, clock: Clock
) -> None:
    phone = async_mock_service(hass, "notify", "mobile_app_pixel")
    async_mock_service(hass, "notify", "persistent_notification")  # not a mobile app
    hass.states.async_set(CHAT, "unknown")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")

    result = await start_setup(hass)
    assert set(target_choices(result)) == {PHONE, CHAT}
    assert fields(result)["alert_targets"].config["multiple"] is True
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Master Bath",
            "humidity_sensor": HUMIDITY,
            "fan": "fan.bath_fan",
            "alert_targets": [PHONE],
        },
    )
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    turn_on = async_mock_service(hass, "fan", "turn_on")
    async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    set_humidity(hass, 82)
    await clock.advance(46)

    assert hass.states.get(STATUS).state == "not_clearing"
    [call] = phone
    assert call.data["message"].startswith("Master Bath fan: still 82%")


async def test_configure_changes_the_alert_targets(hass: HomeAssistant, clock: Clock) -> None:
    phone = async_mock_service(hass, "notify", "mobile_app_pixel")
    send_message = async_mock_service(hass, "notify", "send_message")
    hass.states.async_set(CHAT, "unknown")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass, alert_targets=[PHONE])

    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert set(target_choices(result)) == {PHONE, CHAT}
    assert suggested(result)["alert_targets"] == [PHONE]
    await hass.config_entries.options.async_configure(
        result["flow_id"],
        {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan", "alert_targets": [CHAT]},
    )
    await hass.async_block_till_done()
    turn_on = async_mock_service(hass, "fan", "turn_on")
    async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    set_humidity(hass, 82)
    await clock.advance(46)

    assert phone == []
    [call] = send_message
    assert call.data["entity_id"] == CHAT

    # Clearing the field in Configure leaves no targets.
    result = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(
        result["flow_id"], {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"}
    )
    await hass.async_block_till_done()
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert not suggested(result)["alert_targets"]
