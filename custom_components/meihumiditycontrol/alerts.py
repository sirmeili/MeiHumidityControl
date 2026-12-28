"""Alerts: the text, the notifications to the alert targets, the
``meihumiditycontrol_alert`` event, and the replies from mobile app buttons.

Each notification's action identifiers name the helper (its config entry) and
the run (the core's ``run_id``), so a reply for a run that has ended is ignored
by the core.
"""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_ALERT_TARGETS, DOMAIN, EVENT_ALERT
from .core import Alert, ExtendPressed, StopPressed, Tuning

_LOGGER = logging.getLogger(__name__)

MOBILE_APP_PREFIX = "mobile_app_"
ACTION_PREFIX = DOMAIN.upper()
STOP = "STOP"
EXTEND = "EXTEND"


def alert_targets(entry: ConfigEntry) -> list[str]:
    """The configured targets: notify entity ids and notify service names
    (``notify.mobile_app_<device>``)."""
    return list(entry.options.get(CONF_ALERT_TARGETS, entry.data.get(CONF_ALERT_TARGETS, [])))


def alert_message(name: str, alert: Alert, tuning: Tuning) -> str:
    """E.g. "Master Bath fan: still 74% 45 min after the shower. Fan stays on up to 60 min more." """
    if alert.humidity is None:
        humidity = "humidity unknown"
    else:
        humidity = f"still {alert.humidity:.0f}%"
    if alert.minutes_since_shower_ended is None:
        when = ", the shower never ended" if alert.humidity is not None else ""
    else:
        when = f" {alert.minutes_since_shower_ended:.0f} min after the shower"
    if alert.minutes_more > 0:
        then = f"Fan stays on up to {alert.minutes_more:.0f} min more."
    else:
        then = f"Fan turned off at its {tuning.never_run_longer_than:.0f} min limit."
    return f"{name} fan: {humidity}{when}. {then}"


def action_id(verb: str, entry_id: str, run_id: int) -> str:
    return f"{ACTION_PREFIX}_{verb}_{entry_id}_{run_id}"


def reply_event(action: str, entry_id: str) -> StopPressed | ExtendPressed | None:
    """The core event for a mobile app button reply to this helper; None if the
    action is not one of this helper's."""
    for verb, event in ((STOP, StopPressed), (EXTEND, ExtendPressed)):
        prefix = action_id(verb, entry_id, 0)[:-1]
        if action.startswith(prefix):
            run_id = action[len(prefix):]
            if run_id.isdigit():
                return event(run_id=int(run_id))
    return None


def _service_name(target: str) -> str:
    return target.removeprefix("notify.")


async def async_send_alert(
    hass: HomeAssistant, entry: ConfigEntry, name: str, alert: Alert, tuning: Tuning
) -> None:
    """Fire the alert event, then notify every alert target."""
    message = alert_message(name, alert, tuning)
    title = f"{name} fan"
    turn_off = action_id(STOP, entry.entry_id, alert.run_id)
    keep_going = action_id(EXTEND, entry.entry_id, alert.run_id)
    hass.bus.async_fire(
        EVENT_ALERT,
        {
            "entry_id": entry.entry_id,
            "name": name,
            "message": message,
            "humidity": alert.humidity,
            "minutes_since_shower_ended": alert.minutes_since_shower_ended,
            "minutes_more": alert.minutes_more,
            "run_id": alert.run_id,
            "turn_off_action": turn_off,
            "keep_going_action": keep_going,
        },
    )
    for target in alert_targets(entry):
        try:
            await _notify(hass, target, title, message, turn_off, keep_going, alert)
        except Exception:  # one broken target must not stop the others
            _LOGGER.exception("%s: could not send the alert to %s", name, target)


async def _notify(hass, target, title, message, turn_off, keep_going, alert) -> None:
    service = _service_name(target)
    if service.startswith(MOBILE_APP_PREFIX):
        data = {"message": message, "title": title}
        if alert.minutes_more > 0:  # nothing left to turn off or keep going at the cap
            data["data"] = {
                "actions": [
                    {"action": turn_off, "title": "Turn off"},
                    {"action": keep_going, "title": "Keep going"},
                ]
            }
        await hass.services.async_call("notify", service, data, blocking=False)
    elif hass.states.get(target) is not None:  # a notify entity
        await hass.services.async_call(
            "notify",
            "send_message",
            {"entity_id": target, "message": message, "title": title},
            blocking=False,
        )
    else:  # a legacy notify service
        await hass.services.async_call(
            "notify", service, {"message": message, "title": title}, blocking=False
        )
