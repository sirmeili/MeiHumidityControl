"""Seam 2: adding a Humidity control helper and the entities it creates."""

from homeassistant import config_entries
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

from .conftest import DOMAIN, RATE, STATUS, add_helper, set_humidity


async def test_setup_form_adds_a_helper_with_a_status_sensor(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")

    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    fields = {str(key): value for key, value in result["data_schema"].schema.items()}
    assert fields["humidity_sensor"].config["domain"] == ["sensor"]
    assert fields["humidity_sensor"].config["device_class"] == ["humidity"]
    assert fields["fan"].config["domain"] == ["fan", "switch"]
    result =await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"name": "Master Bath", "humidity_sensor": "sensor.bath_humidity", "fan": "fan.bath_fan"},
    )
    await hass.async_block_till_done()

    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Master Bath"
    assert hass.states.get(STATUS).state == "idle"


async def test_status_and_rate_sensors_share_the_helpers_device(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)

    entities = er.async_get(hass)
    status = entities.async_get(STATUS)
    rate = entities.async_get(RATE)
    assert status.device_id is not None
    assert rate.device_id == status.device_id
    device = dr.async_get(hass).async_get(status.device_id)
    assert device.name == "Master Bath"
    assert device.config_entry_id == entry.entry_id

    state = hass.states.get(STATUS)
    assert state.attributes["options"] == [
        "idle", "manual", "shower", "humid", "not_clearing", "hands_off"
    ]
    assert set(state.attributes) >= {
        "reason", "started_at", "fan_on_at", "shower_ended_at", "alert_due_at", "ends_by",
        "start_humidity", "peak_humidity", "stop_target", "reference_humidity",
        "reference_paused", "humidity_available", "alert_sent", "shower_run",
        "last_decision", "updated_at",
    }
    assert rate.entity_category is EntityCategory.DIAGNOSTIC
    assert rate.options["sensor"]["suggested_display_precision"] == 2
    assert hass.states.get(RATE).state == "unknown"
