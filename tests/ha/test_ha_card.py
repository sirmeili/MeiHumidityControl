"""Seam 2: the integration serves its dashboard card and registers it with the
frontend itself, so no resource is added by hand."""

from pathlib import Path

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.core import HomeAssistant

from .conftest import add_helper, set_humidity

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
