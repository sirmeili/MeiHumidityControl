// Reading a helper's status entity: finding it from the device, and what the
// card says about it. Shared by every layout.

import type { HassEntityState, HomeAssistant } from "./hass";

export const DOMAIN = "meihumiditycontrol";
export const CARD_TYPE = "mei-humidity-control-card";

/** Status values that mean a run is going (the fan is being managed). */
export const RUN_STATUSES = ["manual", "shower", "humid", "not_clearing"];

/** The card greys out when a run's status has not been updated for this long. */
export const STALE_AFTER_MS = 10 * 60 * 1000;

export const STATUS_LABELS: Record<string, string> = {
  idle: "Idle",
  manual: "Manual",
  shower: "Shower",
  humid: "Humid",
  not_clearing: "Not clearing",
  hands_off: "Hands off",
};

/** The entity of `device` with the given translation key (e.g. "status"). */
export function findEntity(
  hass: HomeAssistant,
  deviceId: string | undefined,
  translationKey: string,
): string | undefined {
  if (!deviceId) return undefined;
  return Object.values(hass.entities ?? {}).find(
    (e) =>
      e.device_id === deviceId &&
      e.platform === DOMAIN &&
      e.translation_key === translationKey,
  )?.entity_id;
}

/** The first Humidity control helper's device, for the card picker's preview. */
export function firstDevice(hass: HomeAssistant): string | undefined {
  return Object.values(hass.entities ?? {}).find(
    (e) => e.platform === DOMAIN && e.translation_key === "status" && e.device_id,
  )?.device_id ?? undefined;
}

function deviceName(hass: HomeAssistant, deviceId: string): string {
  const device = hass.devices?.[deviceId];
  return device?.name_by_user || device?.name || "Humidity control";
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
  config: { device: string; name?: string; reference_name?: string },
  view: StatusView,
): CardNames {
  const referenceId = view.attributes.reference_sensor;
  return {
    title: setName(config.name) ?? deviceName(hass, config.device),
    reference:
      typeof referenceId === "string" && referenceId
        ? (setName(config.reference_name) ??
          shortName(hass.states[referenceId]?.attributes.friendly_name, referenceId))
        : undefined,
  };
}

/** A name from the card's settings, trimmed; undefined when nothing is left. */
function setName(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

export interface StatusView {
  /** idle, manual, shower, humid, not_clearing, hands_off; or unavailable. */
  value: string;
  label: string;
  running: boolean;
  /** Greyed: stale during a run, the humidity sensor gone, or the helper failed. */
  greyed: boolean;
  /** Why it is greyed, for the text. */
  greyedBecause?: string;
  humidity?: number;
  referencePaused: boolean;
  /** Friendly names of the pause entities that are on. */
  referencePausedBy: string[];
  /** The fan is on / off; undefined while it is unavailable. */
  fanOn?: boolean;
  /** The time part of the line, e.g. "18 min" or "off in 7 min". */
  timeText?: string;
  attributes: Record<string, unknown>;
}

function time(value: unknown): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const t = typeof value === "number" ? value : Date.parse(value);
  return Number.isNaN(t) ? undefined : t;
}

function number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** "7 min", "1 h 32 min". */
export function minutes(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60000));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function readStatus(state: HassEntityState | undefined, now: number): StatusView {
  if (!state || state.state === "unavailable" || state.state === "unknown") {
    return {
      value: "unavailable",
      label: "Unavailable",
      running: false,
      greyed: true,
      referencePaused: false,
      referencePausedBy: [],
      attributes: {},
    };
  }
  const a = state.attributes;
  const value = state.state;
  const running = RUN_STATUSES.includes(value);
  const updatedAt = time(a.updated_at);
  const stale = running && updatedAt !== undefined && now - updatedAt > STALE_AFTER_MS;
  const humidityGone = a.humidity_available === false;

  let timeText: string | undefined;
  const endsBy = time(a.ends_by);
  const startedAt = time(a.started_at);
  if ((value === "manual" || value === "not_clearing") && endsBy !== undefined) {
    timeText = `off in ${minutes(endsBy - now)}`;
  } else if (running && startedAt !== undefined) {
    timeText = minutes(now - startedAt);
  }

  return {
    value,
    label: STATUS_LABELS[value] ?? value,
    running,
    greyed: stale || humidityGone,
    greyedBecause: humidityGone
      ? "humidity unavailable"
      : stale && updatedAt !== undefined
        ? `no data for ${minutes(now - updatedAt)}`
        : undefined,
    humidity: humidityGone ? undefined : number(a.humidity),
    referencePaused: a.reference_paused === true,
    referencePausedBy: Array.isArray(a.reference_paused_by)
      ? a.reference_paused_by.filter((n): n is string => typeof n === "string")
      : [],
    fanOn: typeof a.fan_on === "boolean" ? a.fan_on : undefined,
    timeText,
    attributes: a,
  };
}

/** The one line the line layout shows, e.g. "Shower · 82% · 18 min". Greyed, it
 * says why instead of the figures. The reference-paused note comes before the
 * time, so a narrow card cuts the time rather than the note. */
export function statusLine(view: StatusView): string {
  const parts = [view.label];
  if (view.greyedBecause) {
    parts.push(view.greyedBecause);
  } else if (view.humidity !== undefined) {
    parts.push(`${Math.round(view.humidity)}%`);
  }
  if (view.referencePaused) parts.push(PAUSED_NOTE);
  if (!view.greyed && view.timeText) parts.push(view.timeText);
  return parts.join(" · ");
}

/** "Bedroom humidity" -> "Bedroom": the card's labels are short. */
function shortName(friendly: unknown, entityId: string): string {
  const name = typeof friendly === "string" && friendly ? friendly : entityId.split(".")[1];
  return name.replace(/[ _]humidity$/i, "") || name;
}

export const PAUSED_NOTE = "comparison paused";

/** "Reference paused by: Window fan, Bedroom door": the paused note's tooltip, while
 * the reference is paused by named entities. The note itself says only "comparison
 * paused", so a long list never crowds the card; the more-info dialog lists them too. */
export function referencePausedByText(view: StatusView): string | undefined {
  if (!view.referencePaused || !view.referencePausedBy.length) return undefined;
  return `Reference paused by: ${view.referencePausedBy.join(", ")}`;
}
