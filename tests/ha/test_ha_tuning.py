"""Seam 2: the tuning form under Configure, what saving it does, and the manual run
time, which is a number entity instead."""

from dataclasses import fields as dataclass_fields
from typing import Any

import pytest
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType, InvalidData
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.translation import async_get_translations
from pytest_homeassistant.common import MockConfigEntry, async_mock_service

from custom_components.meihumiditycontrol.core import Tuning

from .conftest import (
    DOMAIN,
    HUMIDITY,
    STATUS,
    Clock,
    add_helper,
    open_configure,
    set_humidity,
    suggested,
)

# The form's tuning values by group: default, unit, minimum, maximum, step.
SPEC = {
    "starting": {
        "fast_rise_rate": (0.8, "%/min", 0.1, 5, 0.05),
        "hard_limit": (80, "%", 50, 100, 1),
        "above_reference_to_start": (10, "%", 1, 40, 0.5),
        "reference_rise_rate": (0.3, "%/min", 0, 5, 0.05),
        "rise_to_shower": (5, "%", 1, 30, 0.5),
    },
    "stopping": {
        "above_reference_to_stop": (5, "%", 0, 30, 0.5),
        "drop_from_peak": (5, "%", 1, 30, 0.5),
        "settled_rate": (0.15, "%/min", 0.01, 2, 0.01),
        "settled_for": (3, "min", 0.5, 30, 0.5),
        "minimum_run_time": (10, "min", 0, 120, 1),
    },
    "limits_and_alerts": {
        "alert_after_shower": (45, "min", 5, 240, 1),
        "extra_run_time_after_alert": (60, "min", 0, 240, 1),
        "never_run_longer_than": (180, "min", 10, 720, 1),
        "give_up_after": (20, "min", 5, 240, 1),
        "must_drop_by": (2, "%", 0, 20, 0.5),
    },
}
DEFAULTS = {name: spec[0] for group in SPEC.values() for name, spec in group.items()}
MANUAL_RUN_TIME = "number.master_bath_manual_run_time"


def form_groups(result) -> dict[str, dict]:
    """The form's fields by group: each field's marker to its selector."""
    return {
        str(key): group.schema.schema for key, group in result["data_schema"].schema.items()
    }


def shown(result) -> dict[str, float]:
    """The value each tuning field opens with."""
    return {
        str(key): key.description["suggested_value"]
        for group in form_groups(result).values()
        for key in group
    }


async def save_tuning(hass: HomeAssistant, entry: MockConfigEntry, **changes: float):
    """Open the tuning form, change some fields and submit it with the rest as shown."""
    result = await open_configure(hass, entry, "tuning")
    values = {**shown(result), **changes}
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            group: {str(key): values[str(key)] for key in group_fields}
            for group, group_fields in form_groups(result).items()
        },
    )
    await hass.async_block_till_done()
    return result


async def add_idle_helper(hass: HomeAssistant, humidity: float = 55, **settings) -> MockConfigEntry:
    set_humidity(hass, humidity)
    hass.states.async_set("fan.bath_fan", "off")
    return await add_helper(hass, **settings)


async def test_configure_offers_sensors_and_fan_and_tuning(hass: HomeAssistant) -> None:
    entry = await add_idle_helper(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)

    assert result["type"] is FlowResultType.MENU
    assert result["menu_options"] == ["sensors_and_fan", "tuning"]


async def test_the_tuning_form_shows_every_tuning_value_but_the_manual_run_time(
    hass: HomeAssistant,
) -> None:
    entry = await add_idle_helper(hass)

    result = await open_configure(hass, entry, "tuning")

    assert result["type"] is FlowResultType.FORM
    groups = form_groups(result)
    assert {name: [str(key) for key in group] for name, group in groups.items()} == {
        name: list(group) for name, group in SPEC.items()
    }
    assert shown(result) == DEFAULTS
    assert {*shown(result), "manual_run_time"} == {f.name for f in dataclass_fields(Tuning)}
    for name, group in groups.items():
        for key, selector in group.items():
            _, unit, minimum, maximum, step = SPEC[name][str(key)]
            config = selector.config
            assert config["unit_of_measurement"] == unit, key
            assert (config["min"], config["max"], config["step"]) == (minimum, maximum, step), key


async def test_every_tuning_field_has_a_label_and_help_text_naming_its_default(
    hass: HomeAssistant,
) -> None:
    entry = await add_idle_helper(hass)
    result = await open_configure(hass, entry, "tuning")
    texts = await async_get_translations(hass, "en", "options", {DOMAIN})
    step = f"component.{DOMAIN}.options.step.tuning"

    group_of = {
        str(key): name for name, group in form_groups(result).items() for key in group
    }
    for name in {f.name for f in dataclass_fields(Tuning)} - {"manual_run_time"}:
        section = f"{step}.sections.{group_of[name]}"
        assert texts.get(f"{section}.name"), section
        assert texts.get(f"{section}.data.{name}"), name
        default, unit, *_ = SPEC[group_of[name]][name]
        amount = f"{default}%" if unit == "%" else f"{default} {unit}"
        help_text = texts.get(f"{section}.data_description.{name}", "")
        assert help_text.endswith(f". Default {amount}."), name


async def test_a_saved_tuning_change_applies_at_the_next_evaluation(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    entry = await add_idle_helper(hass, humidity=75)  # under the default 80% limit, and flat
    await clock.advance(5)
    assert hass.states.get(STATUS).state == "idle"

    result = await save_tuning(hass, entry, hard_limit=70)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await clock.advance(3)

    status = hass.states.get(STATUS)
    assert status.state == "shower"
    assert status.attributes["reason"] == "hard_limit"
    assert len(turn_on) == 1


async def test_saving_tuning_mid_run_keeps_the_run(hass: HomeAssistant, clock: Clock) -> None:
    turn_on = async_mock_service(hass, "fan", "turn_on")
    turn_off = async_mock_service(hass, "fan", "turn_off")
    entry = await add_idle_helper(hass)
    set_humidity(hass, 85)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on", context=turn_on[0].context)
    await hass.async_block_till_done()
    before = hass.states.get(STATUS)
    assert before.state == "shower"

    await save_tuning(hass, entry, alert_after_shower=90, hard_limit=95)

    after = hass.states.get(STATUS)
    assert after.state == "shower"
    for name in ("reason", "started_at", "fan_on_at", "start_humidity", "peak_humidity"):
        assert after.attributes[name] == before.attributes[name]
    assert len(turn_on) == 1
    assert turn_off == []


async def test_saved_tuning_survives_a_reload(hass: HomeAssistant) -> None:
    entry = await add_idle_helper(hass)
    await save_tuning(hass, entry, hard_limit=72.5)

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    result = await open_configure(hass, entry, "tuning")
    assert shown(result) == {**DEFAULTS, "hard_limit": 72.5}


@pytest.mark.parametrize("hard_limit", [49, 101])
async def test_a_value_outside_a_fields_limits_is_refused(
    hass: HomeAssistant, hard_limit: float
) -> None:
    entry = await add_idle_helper(hass)

    with pytest.raises(InvalidData) as refused:
        await save_tuning(hass, entry, hard_limit=hard_limit)

    assert "hard_limit" in str(refused.value.schema_errors)
    result = await open_configure(hass, entry, "tuning")
    assert shown(result) == DEFAULTS


async def test_saving_either_step_leaves_the_others_settings_alone(hass: HomeAssistant) -> None:
    settings: dict[str, Any] = {
        "humidity_sensor": HUMIDITY,
        "fan": "fan.bath_fan",
        "reference": "sensor.bedroom_humidity",
        "pause_entities": ["switch.window_fan"],
        "alert_targets": ["notify.family_chat"],
    }
    entry = await add_idle_helper(hass)

    async def shown_settings() -> dict[str, Any]:
        return suggested(await open_configure(hass, entry, "sensors_and_fan"))

    result = await open_configure(hass, entry, "sensors_and_fan")
    await hass.config_entries.options.async_configure(result["flow_id"], settings)
    await hass.async_block_till_done()
    await save_tuning(hass, entry, hard_limit=70)
    assert await shown_settings() == settings

    settings["pause_entities"] = []
    result = await open_configure(hass, entry, "sensors_and_fan")
    await hass.config_entries.options.async_configure(result["flow_id"], settings)
    await hass.async_block_till_done()
    assert await shown_settings() == settings
    result = await open_configure(hass, entry, "tuning")
    assert shown(result) == {**DEFAULTS, "hard_limit": 70}


async def test_tuning_is_not_offered_for_a_helper_that_is_not_running(
    hass: HomeAssistant,
) -> None:
    entry = await add_idle_helper(hass)
    assert await hass.config_entries.async_unload(entry.entry_id)

    result = await open_configure(hass, entry, "tuning")

    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "not_running"


async def set_manual_run_time(hass: HomeAssistant, minutes: float) -> None:
    await hass.services.async_call(
        "number",
        "set_value",
        {"entity_id": MANUAL_RUN_TIME, "value": minutes},
        blocking=True,
    )
    await hass.async_block_till_done()


async def test_the_manual_run_time_is_the_only_number_entity(hass: HomeAssistant) -> None:
    await add_idle_helper(hass)

    assert hass.states.async_entity_ids("number") == [MANUAL_RUN_TIME]
    state = hass.states.get(MANUAL_RUN_TIME)
    assert float(state.state) == 20
    assert state.attributes["unit_of_measurement"] == "min"
    assert (state.attributes["min"], state.attributes["max"], state.attributes["step"]) == (
        1, 240, 1
    )
    entity = er.async_get(hass).async_get(MANUAL_RUN_TIME)
    assert entity.entity_category is EntityCategory.CONFIG


async def test_changing_the_manual_run_time_changes_the_manual_run_in_progress(
    hass: HomeAssistant, clock: Clock
) -> None:
    turn_off = async_mock_service(hass, "fan", "turn_off")
    await add_idle_helper(hass)
    await clock.advance(5)
    hass.states.async_set("fan.bath_fan", "on")  # by hand
    await clock.advance(15)
    await set_manual_run_time(hass, 30)

    await clock.advance(10)  # past the default 20 min
    assert hass.states.get(STATUS).state == "manual"
    assert turn_off == []

    await clock.advance(6)
    assert hass.states.get(STATUS).state == "idle"
    assert len(turn_off) == 1


async def test_the_form_and_the_manual_run_time_leave_each_other_alone(
    hass: HomeAssistant,
) -> None:
    entry = await add_idle_helper(hass)
    await set_manual_run_time(hass, 35)
    await save_tuning(hass, entry, hard_limit=70)
    await set_manual_run_time(hass, 40)

    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()

    assert float(hass.states.get(MANUAL_RUN_TIME).state) == 40
    result = await open_configure(hass, entry, "tuning")
    assert shown(result) == {**DEFAULTS, "hard_limit": 70}


async def test_upgrading_keeps_saved_tuning_and_removes_the_form_values_number_entities(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    """A helper from 0.4.0, which had a number entity for each tuning value."""
    set_humidity(hass, 55)
    hass.states.async_set("fan.bath_fan", "off")
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Master Bath",
        data={"name": "Master Bath", "humidity_sensor": HUMIDITY, "fan": "fan.bath_fan"},
    )
    entry.add_to_hass(hass)
    key = f"{DOMAIN}.{entry.entry_id}.tuning"
    saved = {**DEFAULTS, "hard_limit": 72.5}
    hass_storage[key] = {
        "version": 1,
        "minor_version": 1,
        "key": key,
        "data": {**saved, "manual_run_time": 35},
    }
    entities = er.async_get(hass)
    for name in DEFAULTS:
        entities.async_get_or_create(
            "number", DOMAIN, f"{entry.entry_id}_{name}", config_entry=entry
        )
    others = {
        entities.async_get_or_create(
            domain, DOMAIN, f"{entry.entry_id}_{name}", config_entry=entry
        ).entity_id
        for domain, name in [
            ("number", "manual_run_time"),
            ("sensor", "status"),
            ("sensor", "rate"),
            ("switch", "automatic_control"),
            ("button", "run"),
            ("button", "extend"),
            ("button", "stop"),
        ]
    }

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    left = er.async_entries_for_config_entry(entities, entry.entry_id)
    assert {entity.entity_id for entity in left} == others
    [manual_run_time] = hass.states.async_entity_ids("number")
    assert float(hass.states.get(manual_run_time).state) == 35
    result = await open_configure(hass, entry, "tuning")
    assert shown(result) == saved
