"""Seam 2: Home Assistant serves the integration's own icon and logo, light and
dark, from its brand folder through the brands endpoint."""

import re
import struct
from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from .conftest import DOMAIN, add_helper, set_humidity

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"

BRAND_DIR = Path(__file__).parents[2] / "custom_components/meihumiditycontrol/brand"

# Sizes from the home-assistant/brands image spec: icons square, logos
# landscape with the shortest side in range.
ICONS = {"icon.png": 256, "icon@2x.png": 512, "dark_icon.png": 256, "dark_icon@2x.png": 512}
LOGOS = {
    "logo.png": (128, 256),
    "logo@2x.png": (256, 512),
    "dark_logo.png": (128, 256),
    "dark_logo@2x.png": (256, 512),
}


def png_size(data: bytes) -> tuple[int, int]:
    """Width and height from a PNG's IHDR chunk."""
    assert data[:8] == PNG_SIGNATURE, "not a PNG"
    assert data[12:16] == b"IHDR"
    return struct.unpack(">II", data[16:24])


@pytest.fixture
async def served(
    hass: HomeAssistant,
    hass_client,
    aioclient_mock: AiohttpClientMocker,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> dict[str, bytes]:
    """Each of the eight brand images as the brands endpoint serves it, after a
    helper is set up. The brands CDN has nothing for meihumiditycontrol, and the
    placeholder is turned off, so an image not in the brand folder is a 404."""
    aioclient_mock.get(re.compile(r"^https://brands\.home-assistant\.io/"), status=404)
    # The brands endpoint caches what the CDN answers; keep that out of the repo.
    monkeypatch.setattr(hass.config, "cache_path", lambda *path: str(tmp_path.joinpath(*path)))
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)
    assert await async_setup_component(hass, "brands", {})

    client = await hass_client()
    images = {}
    for image in [*ICONS, *LOGOS]:
        response = await client.get(
            f"/api/brands/integration/{DOMAIN}/{image}?placeholder=no"
        )
        assert response.status == 200, f"{image} is not served"
        assert response.content_type == "image/png"
        images[image] = await response.read()
    return images


async def test_the_icons_are_served_square(served: dict[str, bytes]) -> None:
    for image, side in ICONS.items():
        assert png_size(served[image]) == (side, side), image


async def test_the_logos_are_served_landscape(served: dict[str, bytes]) -> None:
    for image, (shortest, longest) in LOGOS.items():
        width, height = png_size(served[image])
        assert width > height, f"{image} is not landscape"
        assert shortest <= height <= longest, f"{image} is {width}x{height}"


async def test_each_image_is_its_own_not_a_fallback(served: dict[str, bytes]) -> None:
    """HA falls back to another image (dark_icon.png to icon.png, say) when one is
    missing, so a missing or misnamed image shows up as a repeat."""
    assert len(set(served.values())) == len(served)


async def test_each_image_is_the_committed_file(served: dict[str, bytes]) -> None:
    for image, data in served.items():
        assert data == (BRAND_DIR / image).read_bytes(), image


async def test_each_2x_image_is_double_its_1x(served: dict[str, bytes]) -> None:
    for image in served:
        if "@2x" not in image:
            continue
        width, height = png_size(served[image.replace("@2x", "")])
        assert png_size(served[image]) == (2 * width, 2 * height), image
