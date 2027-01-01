"""Seam 2: the integration serves its dashboard card and registers it with the
frontend itself, so no resource is added by hand."""

from pathlib import Path

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.core import HomeAssistant

from .conftest import HUMIDITY, STATUS, add_helper, open_configure, set_humidity

CARD_FILE = (
    Path(__file__).parents[2]
    / "custom_components/meihumiditycontrol/frontend/mei-humidity-control-card.js"
)


async def test_the_card_is_registered_and_served(hass: HomeAssistant, hass_client) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)

    registered = hass.data[DATA_EXTRA_MODULE_URL].urls
    urls = [url for url in registered if "mei-humidity-control-card" in url]
    assert len(urls) == 1

    client = await hass_client()
    response = await client.get(urls[0])
    assert response.status == 200
    assert await response.text() == CARD_FILE.read_text()
    assert "mei-humidity-control-card" in CARD_FILE.read_text()


async def test_the_status_names_the_sensors_the_graph_reads(hass: HomeAssistant) -> None:
    """The graph layout reads the humidity and reference history, so the status
    says which entities they are; with no reference it says None."""
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    hass.states.async_set("sensor.bedroom_humidity", "50", {"device_class": "humidity"})
    entry = await add_helper(hass, reference="sensor.bedroom_humidity")

    attributes = hass.states.get(STATUS).attributes
    assert attributes["humidity_sensor"] == HUMIDITY
    assert attributes["reference_sensor"] == "sensor.bedroom_humidity"

    result = await open_configure(hass, entry, "sensors_and_fan")
    await hass.config_entries.options.async_configure(
        result["flow_id"], {"humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"}
    )
    await hass.async_block_till_done()
    assert hass.states.get(STATUS).attributes["reference_sensor"] is None
