"""Serves the bundled dashboard card and registers it with the frontend, so the
card works with no resource added by hand.

The file is built from ``card/`` (``npm run build``) into ``frontend/``.
"""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import DOMAIN

CARD_FILE = Path(__file__).parent / "frontend" / "mei-humidity-control-card.js"
CARD_URL = f"/{DOMAIN}/mei-humidity-control-card.js"


async def async_register_card(hass: HomeAssistant) -> None:
    integration = await async_get_integration(hass, DOMAIN)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(CARD_URL, str(CARD_FILE), cache_headers=True)]
    )
    # The version busts the browser cache after an upgrade.
    add_extra_js_url(hass, f"{CARD_URL}?v={integration.version}")
