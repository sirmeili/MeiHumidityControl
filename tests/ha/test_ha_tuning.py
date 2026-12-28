"""Seam 2: every tuning value is a number entity on the helper's device, changed live."""

from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from pytest_homeassistant.common import async_mock_service

from .conftest import STATUS, Clock, add_helper, set_humidity

# The spec's tuning table: entity, default, unit.
SPEC_DEFAULTS = {
    "number.master_bath_fast_rise_rate": (0.8, "%/min"),
    "number.master_bath_hard_limit": (80, "%"),
    "number.master_bath_above_reference_to_start": (10, "%"),
    "number.master_bath_reference_rise_rate": (0.3, "%/min"),
    "number.master_bath_above_reference_to_stop": (5, "%"),
    "number.master_bath_rise_to_shower": (5, "%"),
    "number.master_bath_drop_from_peak": (5, "%"),
    "number.master_bath_settled_rate": (0.15, "%/min"),
    "number.master_bath_settled_for": (3, "min"),
    "number.master_bath_minimum_run_time": (10, "min"),
    "number.master_bath_alert_after_the_shower": (45, "min"),
    "number.master_bath_extra_run_time_after_alert": (60, "min"),
    "number.master_bath_never_run_longer_than": (180, "min"),
    "number.master_bath_give_up_after_no_shower": (20, "min"),
    "number.master_bath_must_drop_by": (2, "%"),
    "number.master_bath_manual_run_time": (20, "min"),
}
HARD_LIMIT = "number.master_bath_hard_limit"


async def set_number(hass: HomeAssistant, entity_id: str, value: float) -> None:
    await hass.services.async_call(
        "number", "set_value", {"entity_id": entity_id, "value": value}, blocking=True
    )
    await hass.async_block_till_done()


async def test_every_tuning_value_is_a_config_number_with_the_spec_default(
    hass: HomeAssistant,
) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)

    entities = er.async_get(hass)
    device = entities.async_get(STATUS).device_id
    numbers = [e for e in er.async_entries_for_device(entities, device) if e.domain == "number"]
    assert {e.entity_id for e in numbers} == set(SPEC_DEFAULTS)
    for entity_id, (default, unit) in SPEC_DEFAULTS.items():
        assert entities.async_get(entity_id).entity_category is EntityCategory.CONFIG
        state = hass.states.get(entity_id)
        assert float(state.state) == default, entity_id
        assert state.attributes["unit_of_measurement"] == unit, entity_id


async def test_a_tuning_change_applies_at_the_next_evaluation(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    set_humidity(hass, 75)  # under the default 80% hard limit, and flat
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)
    await clock.advance(5)
    assert hass.states.get(STATUS).state == "idle"

    await set_number(hass, HARD_LIMIT, 70)
    assert float(hass.states.get(HARD_LIMIT).state) == 70
    await clock.advance(3)

    status = hass.states.get(STATUS)
    assert status.state == "shower"
    assert status.attributes["reason"] == "hard_limit"
    assert len(turn_on) == 1


async def test_a_tuning_change_mid_run_keeps_the_run(hass: HomeAssistant, clock: Clock) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    await add_helper(hass)
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    await hass.async_block_till_done()
    started_at = hass.states.get(STATUS).attributes["started_at"]

    await set_number(hass, "number.master_bath_alert_after_the_shower", 90)
    await set_number(hass, HARD_LIMIT, 95)

    status = hass.states.get(STATUS)
    assert status.state == "shower"
    assert status.attributes["started_at"] == started_at
    assert turn_off == []


async def test_tuning_values_survive_a_reload(hass: HomeAssistant) -> None:
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = await add_helper(hass)
    await set_number(hass, HARD_LIMIT, 72.5)

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert float(hass.states.get(HARD_LIMIT).state) == 72.5
