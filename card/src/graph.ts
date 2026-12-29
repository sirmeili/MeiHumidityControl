// The graph layout: the helper's name and status, the humidity now, and a small
// graph of the last 60 minutes of humidity and reference from Home Assistant's
// history, with the current run shaded and the stop line drawn.

import { LitElement, css, html, nothing, svg, type PropertyValues, type TemplateResult } from "lit";

import type { HomeAssistant } from "./hass";
import { humidityChart, humidityChartStyles, number, readHistory, Series, time } from "./humidity-chart";
import type { CardNames } from "./names";
import { minutes, PAUSED_NOTE, referencePausedByText, type StatusView } from "./status";

export const GRAPH_MINUTES = 60;
const WINDOW_MS = GRAPH_MINUTES * 60 * 1000;
/** The graph's drawing box; the SVG stretches it to the card's width. */
const W = 240;
const H = 64;

function attr<T>(view: StatusView, name: string, kind: "string" | "number"): T | undefined {
  const v = view.attributes[name];
  return typeof v === kind ? (v as T) : undefined;
}

class MeiHumidityControlGraph extends LitElement {
  static properties = {
    hass: { attribute: false },
    view: { attribute: false },
    names: { attribute: false },
  };

  hass?: HomeAssistant;
  view?: StatusView;
  /** The card's title and what it calls the reference. */
  names: CardNames = { title: "" };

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
      const history = await readHistory(this.hass, ids, now - WINDOW_MS, now);
      if (key !== this._readFor) return; // the sensors changed meanwhile
      if (humidity) this._humidity.set(history[humidity]);
      if (reference) this._reference.set(history[reference]);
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

    const chart = humidityChart({
      from,
      to: now,
      width: W,
      height: H,
      humidity: this._humidity.points,
      reference: this._reference.points,
      referencePaused: view.referencePaused,
      stop,
      include: humidity === undefined ? [] : [humidity],
    });

    const runX = startedAt !== undefined ? Number(chart.x(startedAt)) : undefined;
    const subtitle = this._subtitle(view, this.names.reference, humidity);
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
            <div class="name">${this.names.title}</div>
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
          aria-label=${`${this.names.title} humidity over the last hour${humidity === undefined ? "" : `, now ${Math.round(humidity)} percent`}`}
        >
          ${runX !== undefined
            ? svg`<rect class="run" x=${runX} y="0" width=${W - runX} height=${H}></rect>`
            : nothing}
          ${chart.stopLine}
          ${chart.lines}
        </svg>
        <div class="legend">
          <span>−${GRAPH_MINUTES} min</span>
          <span class="keys">
            ${this.names.reference ? html`<span class="key-reference">— ${this.names.reference}</span>` : nothing}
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

  static styles = [humidityChartStyles, css`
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
  `];
}

if (!customElements.get("mei-humidity-control-graph")) {
  customElements.define("mei-humidity-control-graph", MeiHumidityControlGraph);
}

export function renderGraph(names: CardNames, view: StatusView, hass: HomeAssistant): TemplateResult {
  return html`<mei-humidity-control-graph
    .hass=${hass}
    .view=${view}
    .names=${names}
    ?greyed=${view.greyed}
  ></mei-humidity-control-graph>`;
}
