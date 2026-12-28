// The names the card shows: its title and what it calls the reference. Each
// comes from the card's settings or, where one is unset, from Home Assistant.

import type { HomeAssistant } from "./hass";
import type { StatusView } from "./status";

/** The card's settings the names come from. */
export interface CardNameSettings {
  /** The helper's device; its name is the title's fallback. */
  device?: string;
  /** The card's title; empty or unset means the device's name. */
  name?: string;
  /** What the card calls the reference; empty or unset means the reference
   * sensor's name. */
  reference_name?: string;
}

/** The names the card shows, from its settings or, where one is unset, empty
 * or only spaces, from Home Assistant. */
export interface CardNames {
  /** The card's title. */
  title: string;
  /** What the card calls the reference; undefined while the status names no
   * reference sensor. */
  reference?: string;
}

/** The one place the card's names are worked out; the layouts take them. */
export function cardNames(
  hass: HomeAssistant,
  settings: CardNameSettings,
  view: StatusView,
): CardNames {
  const referenceId = view.attributes.reference_sensor;
  return {
    title: configuredName(settings.name) ?? deviceName(hass, settings.device),
    reference:
      typeof referenceId === "string" && referenceId
        ? (configuredName(settings.reference_name) ??
          shortName(hass.states[referenceId]?.attributes.friendly_name, referenceId))
        : undefined,
  };
}

/** A name set in the card's settings, trimmed; undefined when nothing is left. */
function configuredName(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function deviceName(hass: HomeAssistant, deviceId: string | undefined): string {
  const device = deviceId ? hass.devices?.[deviceId] : undefined;
  return device?.name_by_user || device?.name || "Humidity control";
}

/** "Bedroom humidity" -> "Bedroom": the card's labels are short. */
function shortName(friendly: unknown, entityId: string): string {
  const name = typeof friendly === "string" && friendly ? friendly : entityId.split(".")[1];
  return name.replace(/[ _]humidity$/i, "") || name;
}
