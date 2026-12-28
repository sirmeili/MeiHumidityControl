"""The controller: wires the decision core to Home Assistant.

It turns entity state changes and the 30-second tick into the core's input
events, runs every event through ``step``, saves the new state, makes the fan
calls the core asks for, and hands the status to the entities.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import fields, replace
from collections import deque
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Context, Event, EventStateChangedData, HomeAssistant, State, callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .alerts import async_send_alert, reply_event
from .const import (
    CONF_FAN,
    CONF_HUMIDITY_SENSOR,
    CONF_PAUSE_ENTITIES,
    CONF_REFERENCE,
    DOMAIN,
    EVENT_MOBILE_APP_ACTION,
    TICK_SECONDS,
    settings_of,
)
from .core import (
    Alert,
    Config,
    FanChanged,
    FanOff,
    FanOn,
    HumiditySample,
    PauseChanged,
    ReferenceSample,
    Started,
    Status,
    StatusValue,
    Tick,
    Tuning,
    TuningChanged,
    dump_state,
    load_state,
    step,
)

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION = 1


def _store(hass: HomeAssistant, entry: ConfigEntry) -> Store:
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}")


def _tuning_store(hass: HomeAssistant, entry: ConfigEntry) -> Store:
    """The number entities' values, kept apart from the core's state."""
    return Store(hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}.tuning")


async def async_remove_saved_state(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await _store(hass, entry).async_remove()
    await _tuning_store(hass, entry).async_remove()


def _tuning_dict(tuning: Tuning) -> dict[str, float]:
    return {f.name: getattr(tuning, f.name) for f in fields(Tuning)}


def _on_off(state: State | None) -> bool | None:
    """A fan or switch state as on / off, or None while it is unavailable."""
    if state is None or state.state not in ("on", "off"):
        return None
    return state.state == "on"


def _is_on(state: State | None) -> bool:
    """Whether a pause entity is on; unavailable or unknown counts as off."""
    return state is not None and state.state == "on"


def _number(state: State | None) -> float | None:
    """A sensor reading, or None while it is unavailable, unknown or not a number."""
    try:
        return float(state.state)
    except (AttributeError, ValueError):
        return None


class Controller:
    """Runs one Humidity control helper."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.name: str = entry.title
        # The setup form's answers, overridden by the options form's once saved.
        settings = settings_of(entry)
        self.humidity_sensor: str = settings[CONF_HUMIDITY_SENSOR]
        self.fan: str = settings[CONF_FAN]
        self.reference: str | None = settings.get(CONF_REFERENCE) or None
        self.pause_entities: list[str] = list(settings.get(CONF_PAUSE_ENTITIES) or [])
        self._store = _store(hass, entry)
        self._tuning_store = _tuning_store(hass, entry)
        self._tuning = Tuning()
        self._state = None
        self._saved: dict[str, Any] | None = None
        self._saves: set[asyncio.Task] = set()
        # Contexts of the helper's own fan calls, to tell its changes from a person's.
        self._own_contexts: deque[str] = deque(maxlen=20)
        self._unsubscribe: list[Callable[[], None]] = []
        self.status: Status | None = None
        self._listeners: list[Callable[[], None]] = []

    @property
    def tuning(self) -> Tuning:
        return self._tuning

    def set_tuning(self, name: str, value: float) -> None:
        """A number entity changed `name`: save it and evaluate with it at once."""
        self._tuning = replace(self._tuning, **{name: value})
        self._track(self._tuning_store.async_save(_tuning_dict(self._tuning)))
        self._step(TuningChanged())

    @property
    def config(self) -> Config:
        pause_names = {
            entity_id: state.name
            for entity_id in self.pause_entities
            if (state := self.hass.states.get(entity_id)) is not None
        }
        if self.reference is None:
            return Config(has_reference=False, pause_names=pause_names)
        state = self.hass.states.get(self.reference)
        return Config(
            has_reference=True,
            reference_name=state.name if state else self.reference,
            pause_names=pause_names,
        )

    # -- lifecycle ---------------------------------------------------------------

    async def async_start(self) -> None:
        """Resume from the saved state, then follow the entities and tick."""
        saved_tuning = await self._tuning_store.async_load() or {}
        names = {f.name for f in fields(Tuning)}
        self._tuning = Tuning(**{k: v for k, v in saved_tuning.items() if k in names})
        saved = await self._store.async_load()
        self._saved = saved
        self._state = load_state(saved)
        self._step(Started(fan_on=_on_off(self.hass.states.get(self.fan))))
        self._step(HumiditySample(_number(self.hass.states.get(self.humidity_sensor))))
        if self.reference is not None:
            self._step(ReferenceSample(_number(self.hass.states.get(self.reference))))
        for entity_id in self.pause_entities:
            self._step(PauseChanged(entity_id, _is_on(self.hass.states.get(entity_id))))
        self._unsubscribe = [
            async_track_state_change_event(
                self.hass, self.humidity_sensor, self._humidity_changed
            ),
            async_track_state_change_event(self.hass, self.fan, self._fan_changed),
            # Always tick: start clocks and the start-up wait need time to pass
            # while the sensor is quiet, not only during a run.
            async_track_time_interval(
                self.hass, self._tick, timedelta(seconds=TICK_SECONDS)
            ),
            self.hass.bus.async_listen(EVENT_MOBILE_APP_ACTION, self._alert_reply),
        ]
        if self.reference is not None:
            self._unsubscribe.append(
                async_track_state_change_event(
                    self.hass, self.reference, self._reference_changed
                )
            )
        if self.pause_entities:
            self._unsubscribe.append(
                async_track_state_change_event(
                    self.hass, self.pause_entities, self._pause_changed
                )
            )

    async def async_stop(self) -> None:
        """Stop following the entities and finish saving."""
        for unsubscribe in self._unsubscribe:
            unsubscribe()
        self._unsubscribe = []
        if self._saves:
            await asyncio.gather(*self._saves)

    def add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Call `listener` after every step; returns the function that removes it."""
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    # -- inputs ------------------------------------------------------------------

    @callback
    def _humidity_changed(self, event: Event[EventStateChangedData]) -> None:
        self._step(HumiditySample(_number(event.data["new_state"])))

    @callback
    def _reference_changed(self, event: Event[EventStateChangedData]) -> None:
        self._step(ReferenceSample(_number(event.data["new_state"])))

    @callback
    def _pause_changed(self, event: Event[EventStateChangedData]) -> None:
        self._step(PauseChanged(event.data["entity_id"], _is_on(event.data["new_state"])))

    @callback
    def _fan_changed(self, event: Event[EventStateChangedData]) -> None:
        old, new = event.data["old_state"], event.data["new_state"]
        on = _on_off(new)
        if old is not None and on == _on_off(old):
            return  # only attributes changed
        if on is None:
            _LOGGER.warning("%s: fan %s is unavailable", self.name, self.fan)
        by_helper = new is not None and (
            new.context.id in self._own_contexts
            or new.context.parent_id in self._own_contexts
        )
        self._step(FanChanged(on=on, by_helper=by_helper))

    @callback
    def _alert_reply(self, event: Event) -> None:
        """Turn off / Keep going tapped on an alert; the core ignores a stale one."""
        reply = reply_event(str(event.data.get("action", "")), self.entry.entry_id)
        if reply is not None:
            self._step(reply)

    @callback
    def _tick(self, _now) -> None:
        self._step(Tick())

    @property
    def hands_off(self) -> bool:
        """Automatic control is off (the core keeps it, saved across restarts)."""
        return self.status is not None and self.status.value is StatusValue.HANDS_OFF

    @property
    def fan_on(self) -> bool | None:
        """The fan is on / off, or None while it is unavailable."""
        return _on_off(self.hass.states.get(self.fan))

    def send(self, event) -> None:
        """Run an input event from an entity (a button or the switch) through the core."""
        self._step(event)

    # -- the step ----------------------------------------------------------------

    def _step(self, event) -> None:
        self._state, actions, self.status = step(
            self._state, event, dt_util.utcnow(), self.tuning, self.config
        )
        self._save()
        for action in actions:
            if isinstance(action, (FanOn, FanOff)):
                self._switch_fan(isinstance(action, FanOn))
            elif isinstance(action, Alert):
                self.hass.async_create_task(
                    async_send_alert(self.hass, self.entry, self.name, action, self.tuning)
                )
        for listener in list(self._listeners):
            listener()

    def _save(self) -> None:
        data = dump_state(self._state)
        if data == self._saved:
            return
        self._saved = data
        self._track(self._store.async_save(data))

    def _track(self, save) -> None:
        """Run a save in the background; unload waits for it."""
        task = self.hass.async_create_task(save)
        self._saves.add(task)
        task.add_done_callback(self._saves.discard)

    def _switch_fan(self, on: bool) -> None:
        if _on_off(self.hass.states.get(self.fan)) is None:
            # The core keeps the action owed and sends it again when the fan returns.
            _LOGGER.warning(
                "%s: fan %s is unavailable; it will be turned %s when it returns",
                self.name,
                self.fan,
                "on" if on else "off",
            )
            return
        context = Context()
        self._own_contexts.append(context.id)
        self.hass.async_create_task(
            self.hass.services.async_call(
                self.fan.split(".")[0],
                "turn_on" if on else "turn_off",
                {"entity_id": self.fan},
                context=context,
            )
        )
