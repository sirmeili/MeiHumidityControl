// The humidity chart's drawing, for any time window: the bathroom humidity and
// reference series (history read once, then live readings), their lines (broken
// where a reading was unavailable, the last reading carried on to the window's
// end), the stop line, the paused-reference style and the humidity scale. The
// Graph layout draws its last hour with it; callers add their own run shading
// underneath using the chart's `x`.

import { css, nothing, svg, type SVGTemplateResult } from "lit";

import type { HassHistoryState, HomeAssistant } from "./hass";

/** The humidity scale spans at least this many points, so a quiet stretch
 * doesn't look like a storm. */
const MIN_SPAN = 20;

export interface Point {
  t: number;
  v: number;
}

/** A reading, or null where the sensor was unavailable (the line breaks). */
export type Reading = Point | null;

/** A state as a number, or undefined if it isn't one (unavailable, unknown). */
export function number(state: string | undefined): number | undefined {
  if (state === undefined) return undefined;
  const v = Number.parseFloat(state);
  return Number.isFinite(v) ? v : undefined;
}

/** An ISO timestamp as milliseconds, or undefined if it isn't one. */
export function time(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const t = Date.parse(value);
  return Number.isNaN(t) ? undefined : t;
}

/** A sensor's history as readings; non-numbers (unavailable) break the line. */
function toReadings(states: HassHistoryState[] | undefined): Reading[] {
  return (states ?? []).map((s) => {
    const v = number(s.s);
    const t = (s.lu ?? s.lc ?? 0) * 1000;
    return v === undefined ? null : { t, v };
  });
}

/** Reads the sensors' history from `from` to `to` from Home Assistant's
 * recorder, as readings per entity. Throws if it can't (no recorder, no access). */
export async function readHistory(
  hass: HomeAssistant,
  entityIds: string[],
  from: number,
  to: number,
): Promise<Record<string, Reading[]>> {
  const history = await hass.callWS<Record<string, HassHistoryState[]>>({
    type: "history/history_during_period",
    start_time: new Date(from).toISOString(),
    end_time: new Date(to).toISOString(),
    entity_ids: entityIds,
    minimal_response: true,
    no_attributes: true,
    significant_changes_only: false,
  });
  return Object.fromEntries(entityIds.map((id) => [id, toReadings(history[id])]));
}

/** Keeps one sensor's series: the history read once, then the live state
 * appended whenever the card renders with a newer one. */
export class Series {
  points: Reading[] = [];
  private lastT = 0;

  set(history: Reading[]) {
    const end = Math.max(0, ...history.map((p) => p?.t ?? 0));
    const live = this.points.filter((p) => p !== null && p.t > end);
    this.points = [...history, ...live];
    this.lastT = Math.max(this.lastT, ...this.points.map((p) => p?.t ?? 0));
  }

  push(hass: HomeAssistant, entityId: string) {
    const state = hass.states[entityId];
    const t = time(state?.last_updated);
    if (!state || t === undefined || t <= this.lastT) return;
    this.lastT = t;
    const v = number(state.state);
    this.points.push(v === undefined ? null : { t, v });
  }

  /** Drops readings before `from`, keeping the last one before it: the line
   * starts at its value. */
  trim(from: number) {
    let first = 0;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      if (p && p.t <= from) first = i;
    }
    this.points = this.points.slice(first);
  }
}

/** The bathroom humidity and reference series for a window: the history read
 * once, then live readings. Make a new one when the sensors change. */
export class HumidityReadings {
  readonly humidity = new Series();
  readonly reference = new Series();

  constructor(
    readonly humidityId?: string,
    readonly referenceId?: string,
  ) {}

  /** Whether these are the readings for these sensors. */
  isFor(humidityId?: string, referenceId?: string): boolean {
    return humidityId === this.humidityId && referenceId === this.referenceId;
  }

  /** Reads the sensors' history from `from` to `to`. Resolves true once read;
   * false without a recorder or access, when the series fill from live
   * readings instead. */
  async read(hass: HomeAssistant, from: number, to: number): Promise<boolean> {
    const ids = [this.humidityId, this.referenceId].filter((id): id is string => !!id);
    if (!ids.length) return false;
    try {
      const history = await readHistory(hass, ids, from, to);
      if (this.humidityId) this.humidity.set(history[this.humidityId]);
      if (this.referenceId) this.reference.set(history[this.referenceId]);
      return true;
    } catch (err) {
      console.warn("mei-humidity-control-card: could not read history", err);
      return false;
    }
  }

  /** Appends the sensors' live states, if newer. */
  push(hass: HomeAssistant) {
    if (this.humidityId) this.humidity.push(hass, this.humidityId);
    if (this.referenceId) this.reference.push(hass, this.referenceId);
  }

  /** Drops readings before `from`, as `Series.trim`. */
  trim(from: number) {
    this.humidity.trim(from);
    this.reference.trim(from);
  }
}

export interface HumidityChartInput {
  /** The time window drawn, in milliseconds; `to` is usually now. */
  from: number;
  to: number;
  /** The drawing box; the SVG stretches it to its element. */
  width: number;
  height: number;
  humidity: Reading[];
  reference: Reading[];
  /** Draws the reference line in the paused style. */
  referencePaused?: boolean;
  /** The running run's stop line, if any. */
  stop?: number;
  /** Where the stop line starts (the run's start); the window's start if unset. */
  stopFrom?: number;
  /** Other values the humidity scale must include (the humidity now). */
  include?: number[];
}

export interface HumidityChart {
  /** A time as an x coordinate in the drawing box, clamped to the window. */
  x: (t: number) => string;
  /** A humidity as a y coordinate in the drawing box. */
  y: (v: number) => string;
  /** The humidity scale: the values at the bottom and top of the box. */
  lo: number;
  hi: number;
  /** The stop line, or nothing. Draw it over any run shading. */
  stopLine: SVGTemplateResult | typeof nothing;
  /** The reference then the humidity lines. Draw them on top. */
  lines: SVGTemplateResult[];
}

/** Lays out the humidity chart for a time window. Style it with
 * `humidityChartStyles`. */
export function humidityChart(input: HumidityChartInput): HumidityChart {
  const { from, to, width: W, height: H, stop } = input;
  const span = to - from;

  // The humidity scale: everything drawn, padded, at least MIN_SPAN tall.
  const values = [...input.humidity, ...input.reference].flatMap((p) => (p ? [p.v] : []));
  if (stop !== undefined) values.push(stop);
  values.push(...(input.include ?? []));
  let lo = values.length ? Math.min(...values) - 3 : 40;
  let hi = values.length ? Math.max(...values) + 3 : 90;
  if (hi - lo < MIN_SPAN) {
    const mid = (hi + lo) / 2;
    lo = mid - MIN_SPAN / 2;
    hi = mid + MIN_SPAN / 2;
  }
  const x = (t: number) => (Math.max(0, Math.min(1, (t - from) / span)) * W).toFixed(1);
  const y = (v: number) => (H - ((v - lo) / (hi - lo)) * H).toFixed(1);

  const stopLine =
    stop !== undefined
      ? svg`<line class="stop" x1=${input.stopFrom === undefined ? "0" : x(input.stopFrom)} x2=${W} y1=${y(stop)} y2=${y(stop)}></line>`
      : nothing;
  const lines = [
    ...paths(input.reference, to, x, y).map(
      (d) => svg`<path class="reference ${input.referencePaused ? "paused" : ""}" d=${d}></path>`,
    ),
    ...paths(input.humidity, to, x, y).map((d) => svg`<path class="humidity" d=${d}></path>`),
  ];
  return { x, y, lo, hi, stopLine, lines };
}

/** The series as SVG paths: straight between readings, the last one carried on
 * to `end`; a gap (unavailable) breaks the line. */
function paths(
  points: Reading[],
  end: number,
  x: (t: number) => string,
  y: (v: number) => string,
): string[] {
  const out: string[] = [];
  let d = "";
  for (const p of points) {
    if (!p) {
      if (d) out.push(d);
      d = "";
    } else {
      d += `${d ? " L" : "M"}${x(p.t)},${y(p.v)}`;
    }
  }
  if (d) out.push(`${d} H${x(end)}`);
  return out;
}

/** The chart's line styles: the stop line, the reference (and its paused
 * style) and the humidity. */
export const humidityChartStyles = css`
  .stop {
    stroke: var(--mhc-stop-color, var(--success-color, #43a047));
    stroke-width: 1;
    stroke-dasharray: 4 4;
    vector-effect: non-scaling-stroke;
  }
  path {
    fill: none;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }
  .reference {
    stroke: var(--secondary-text-color, #727272);
    stroke-width: 1.5;
  }
  .reference.paused {
    stroke-dasharray: 2 3;
    opacity: 0.6;
  }
  .humidity {
    stroke: var(--mhc-color);
    stroke-width: 2.5;
  }
`;
