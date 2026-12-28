// The graph layout: the helper's name and status, the humidity now, and a small
// graph of the last 60 minutes of humidity and reference from Home Assistant's
// history, with the current run shaded and the stop line drawn.

import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";

import type { HassHistoryState, HomeAssistant } from "./hass";
import { minutes, PAUSED_NOTE, referencePausedByText, type CardNames, type StatusView } from "./status";

export const GRAPH_MINUTES = 60;
const WINDOW_MS = GRAPH_MINUTES * 60 * 1000;
/** The graph's drawing box; the SVG stretches it to the card's width. */
const W = 240;
const H = 64;
/** The humidity scale spans at least this many points, so a quiet hour
 * doesn't look like a storm. */
const MIN_SPAN = 20;

interface Point {
  t: number;
  v: number;
}

function number(state: string | undefined): number | undefined {
  if (state === undefined) return undefined;
  const v = Number.parseFloat(state);
  return Number.isFinite(v) ? v : undefined;
}

function time(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const t = Date.parse(value);
  return Number.isNaN(t) ? undefined : t;
}

function attr<T>(view: StatusView, name: string, kind: "string" | "number"): T | undefined {
  const v = view.attributes[name];
  return typeof v === kind ? (v as T) : undefined;
}

/** A sensor's history as points; non-numbers (unavailable) break the line. */
function toPoints(states: HassHistoryState[] | undefined): (Point | null)[] {
  return (states ?? []).map((s) => {
    const v = number(s.s);
    const t = (s.lu ?? s.lc ?? 0) * 1000;
    return v === undefined ? null : { t, v };
  });
}

/** Keeps one sensor's series: the history read once, then the live state
 * appended whenever the card renders with a newer one. */
class Series {
  points: (Point | null)[] = [];
  private lastT = 0;

  set(history: (Point | null)[]) {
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

  trim(from: number) {
    // Keep the last point before the window: the line starts at its value.
    let first = 0;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      if (p && p.t <= from) first = i;
    }
    this.points = this.points.slice(first);
  }
}

class MeiHumidityControlGraph extends LitElement {
  static properties = {
    hass: { attribute: false },
    view: { attribute: false },
    name: {},
    referenceName: {},
  };

  hass?: HomeAssistant;
  view?: StatusView;
  name = "";
  /** What the card calls the reference; unset with no reference sensor. */
  referenceName?: string;

  private _humidity = new Series();
  private _reference = new Series();
  /** "humidity|reference" the history was read for. */
  private _readFor?: string;

  private get _ids(): [string | undefined, string | undefined] {
    if (!this.view) return [undefined, undefined];
    return [
      attr<string>(this.view, "humidity_sensor", "string"),
      attr<string>(this.view, "reference_sensor", "string"),
    ];
  }

  protected willUpdate(changed: PropertyValues) {
    if (!this.hass || !changed.has("hass") && !changed.has("view")) return;
    const [humidity, reference] = this._ids;
    const key = `${humidity ?? ""}|${reference ?? ""}`;
    if (key !== this._readFor) {
      this._readFor = key;
      this._humidity = new Series();
      this._reference = new Series();
      void this._readHistory(key, humidity, reference);
    }
    if (humidity) this._humidity.push(this.hass, humidity);
    if (reference) this._reference.push(this.hass, reference);
  }

  private async _readHistory(key: string, humidity?: string, reference?: string) {
    const ids = [humidity, reference].filter((id): id is string => !!id);
    if (!ids.length || !this.hass) return;
    const now = Date.now();
    try {
      const history = await this.hass.callWS<Record<string, HassHistoryState[]>>({
        type: "history/history_during_period",
        start_time: new Date(now - WINDOW_MS).toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      if (key !== this._readFor) return; // the sensors changed meanwhile
      if (humidity) this._humidity.set(toPoints(history[humidity]));
      if (reference) this._reference.set(toPoints(history[reference]));
      this.requestUpdate();
    } catch (err) {
      // No recorder, or no access: the graph fills from live states instead.
      console.warn("mei-humidity-control-card: could not read history", err);
    }
  }

  protected render() {
    const view = this.view;
    if (!view || !this.hass) return nothing;
    const now = Date.now();
    const from = now - WINDOW_MS;
    this._humidity.trim(from);
    this._reference.trim(from);

    const [humidityId] = this._ids;
    const sensorNow = humidityId ? number(this.hass.states[humidityId]?.state) : undefined;
    const humidity = view.greyedBecause === "humidity unavailable" ? undefined : (view.humidity ?? sensorNow);
    const stop = view.running ? attr<number>(view, "stop_target", "number") : undefined;
    const startedAt = view.running ? time(view.attributes.started_at) : undefined;
    const referenceName = this.referenceName;

    // The humidity scale: everything drawn, padded, at least MIN_SPAN tall.
    const values = [
      ...this._humidity.points,
      ...this._reference.points,
    ].flatMap((p) => (p ? [p.v] : []));
    if (stop !== undefined) values.push(stop);
    if (humidity !== undefined) values.push(humidity);
    let lo = values.length ? Math.min(...values) - 3 : 40;
    let hi = values.length ? Math.max(...values) + 3 : 90;
    if (hi - lo < MIN_SPAN) {
      const mid = (hi + lo) / 2;
      lo = mid - MIN_SPAN / 2;
      hi = mid + MIN_SPAN / 2;
    }
    const x = (t: number) => (Math.max(0, Math.min(1, (t - from) / WINDOW_MS)) * W).toFixed(1);
    const y = (v: number) => (H - ((v - lo) / (hi - lo)) * H).toFixed(1);

    const runX = startedAt !== undefined ? Number(x(startedAt)) : undefined;
    const subtitle = this._subtitle(view, referenceName, humidity);
    // The paused note's tooltip says what is pausing the reference.
    const subtitleTitle =
      (!view.greyedBecause && referencePausedByText(view)) || subtitle;
    const label = view.running && startedAt !== undefined
      ? `${view.label} · ${minutes(now - startedAt)}`
      : view.label;

    return html`
      <div class="graph" title=${attr<string>(view, "last_decision", "string") ?? ""}>
        <div class="head">
          <div class="who">
            <div class="name">${this.name}</div>
            <div class="state">${label}</div>
          </div>
          <div class="now">
            <div class="value">${humidity === undefined ? "–" : `${Math.round(humidity)}%`}</div>
            <div class="sub" title=${subtitleTitle}>${subtitle}</div>
          </div>
        </div>
        <svg
          viewBox="0 0 ${W} ${H}"
          preserveAspectRatio="none"
          role="img"
          aria-label=${`${this.name} humidity over the last hour${humidity === undefined ? "" : `, now ${Math.round(humidity)} percent`}`}
        >
          ${runX !== undefined
            ? svg`<rect class="run" x=${runX} y="0" width=${W - runX} height=${H}></rect>`
            : nothing}
          ${stop !== undefined
            ? svg`<line class="stop" x1="0" x2=${W} y1=${y(stop)} y2=${y(stop)}></line>`
            : nothing}
          ${paths(this._reference.points, now, x, y).map(
            (d) => svg`<path class="reference ${view.referencePaused ? "paused" : ""}" d=${d}></path>`,
          )}
          ${paths(this._humidity.points, now, x, y).map(
            (d) => svg`<path class="humidity" d=${d}></path>`,
          )}
        </svg>
        <div class="legend">
          <span>−${GRAPH_MINUTES} min</span>
          <span class="keys">
            ${referenceName ? html`<span class="key-reference">— ${referenceName}</span>` : nothing}
            ${stop !== undefined
              ? html`<span class="key-stop">- - stop at ${Math.round(stop)}%</span>`
              : nothing}
          </span>
          <span>now</span>
        </div>
      </div>
    `;
  }

  /** The small line under the humidity: why greyed, the paused note, when it
   * goes off, the peak, or how it compares with the reference. */
  private _subtitle(view: StatusView, referenceName?: string, humidity?: number): string {
    if (view.greyedBecause) return view.greyedBecause;
    if (view.referencePaused) return PAUSED_NOTE;
    if (view.value === "manual" || view.value === "not_clearing") return view.timeText ?? "";
    const peak = attr<number>(view, "peak_humidity", "number");
    if (view.running && peak !== undefined) return `peak ${Math.round(peak)}%`;
    const reference = attr<number>(view, "reference_humidity", "number");
    if (reference !== undefined && humidity !== undefined && referenceName) {
      const gap = Math.round(humidity - reference);
      return `${gap >= 0 ? "+" : ""}${gap} vs ${referenceName}`;
    }
    return "";
  }

  static styles = css`
    :host {
      display: block;
      height: 100%;
    }
    .graph {
      height: 100%;
      box-sizing: border-box;
      padding: 12px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .who {
      /* The name and status keep their room; a long subtitle (the paused note)
         is cut instead, with the whole of it in its tooltip. */
      flex: 0 0 auto;
      max-width: 75%;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .name {
      font-size: 14px;
      font-weight: 500;
      line-height: 20px;
      color: var(--primary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .state {
      font-size: 12px;
      font-weight: 600;
      line-height: 16px;
      color: var(--mhc-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .now {
      flex: 0 100 auto;
      min-width: 0;
      text-align: right;
    }
    .value {
      font-size: 22px;
      font-weight: 700;
      line-height: 26px;
      color: var(--primary-text-color);
    }
    .sub {
      font-size: 11px;
      line-height: 14px;
      color: var(--secondary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    svg {
      display: block;
      width: 100%;
      flex: 1;
      min-height: 48px;
      overflow: visible;
    }
    .run {
      fill: var(--mhc-soft);
    }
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
      stroke: var(--secondary-text-color);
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
    .legend {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      line-height: 14px;
      color: var(--secondary-text-color);
      white-space: nowrap;
    }
    .keys {
      min-width: 0;
      display: flex;
      gap: 8px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .key-stop {
      color: var(--mhc-stop-color, var(--success-color, #43a047));
    }
    :host([greyed]) .graph {
      opacity: 0.6;
    }
  `;
}

/** The series as SVG paths: straight between readings, the last one carried on
 * to now; a gap (unavailable) breaks the line. */
function paths(
  points: (Point | null)[],
  now: number,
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
  if (d) out.push(`${d} H${x(now)}`);
  return out;
}

if (!customElements.get("mei-humidity-control-graph")) {
  customElements.define("mei-humidity-control-graph", MeiHumidityControlGraph);
}

export function renderGraph(names: CardNames, view: StatusView, hass: HomeAssistant): TemplateResult {
  return html`<mei-humidity-control-graph
    .hass=${hass}
    .view=${view}
    .name=${names.title}
    .referenceName=${names.reference}
    ?greyed=${view.greyed}
  ></mei-humidity-control-graph>`;
}
