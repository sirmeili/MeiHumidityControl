// The history popup: the History action's dialog. It shows the last 24 hours
// of bathroom humidity and the reference, read once from Home Assistant's
// history when it opens and kept up to date with live readings, with the
// runs shaded on the graph and listed underneath.
//
// It is opened through Home Assistant's dialog manager (`show-dialog`), which
// gives it `hass`, keeps it updated, and closes it on Back. The dialog itself
// is a native modal `<dialog>`: Esc and the close button close it, and it
// fills the screen on a phone.

import { LitElement, css, html, nothing, svg } from "lit";

import type { HomeAssistant } from "./hass";
import {
  humidityChart,
  humidityChartStyles,
  readHistory,
  Series,
  time,
  type Reading,
} from "./humidity-chart";
import { cardNames, type CardNames, type CardNameSettings } from "./names";
import { minutes, readStatus, type StatusView } from "./status";
import { statusColors } from "./styles";

export const HISTORY_DIALOG = "mei-humidity-control-history";

/** The popup's fixed range. */
export const HISTORY_HOURS = 24;
const WINDOW_MS = HISTORY_HOURS * 60 * 60 * 1000;
/** The graph's drawing box; the SVG stretches it to the dialog's width. */
const W = 1000;
const H = 300;

/** Hour marks under the graph, every this many hours. */
const MARK_HOURS = 3;
/** Humidity grid lines, every this many percent. */
const GRID_STEP = 10;
const TICK_MS = 30 * 1000;

function sensor(view: StatusView, name: string): string | undefined {
  const v = view.attributes[name];
  return typeof v === "string" && v ? v : undefined;
}

function attrNumber(view: StatusView, name: string): number | undefined {
  const v = view.attributes[name];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** A run's kind, as the run log names it. */
export type RunKind = "shower" | "humid" | "manual";

export const RUN_KIND_LABELS: Record<RunKind, string> = {
  shower: "Shower run",
  humid: "Humid run",
  manual: "Manual run",
};

/** What a run log entry's end reason says in the run list: "ended: <words>". */
export const END_REASON_LABELS: Record<string, string> = {
  settled: "settled",
  back_to_reference: "back to the reference",
  not_helping: "not helping",
  not_clear_in_time: "not clear in time",
  time_up: "time up",
  extra_time_up: "extra time up",
  overall_cap: "overall cap",
  stopped: "stopped",
  turned_off_by_hand: "turned off by hand",
  hands_off: "hands off",
  became_humid: "became a humid run",
  became_shower: "became a shower run",
};

/** A run as the popup draws it: shaded on the graph and a row in the run list.
 * The running run comes from the Status attributes, finished runs from the
 * run log. */
export interface PopupRun {
  kind: RunKind;
  /** The status whose colour shades it (not_clearing for a shower run past
   * not clearing). */
  status: string;
  start: number;
  /** When it ended; undefined while it is running. */
  end?: number;
  peak?: number;
  /** A finished run's end reason, as the run log names it. */
  endReason?: string;
  /** A finished run's decision text. */
  decision?: string;
  /** When a shower run went not clearing, if it did and the time is known. */
  notClearingAt?: number;
}

function isRunKind(v: unknown): v is RunKind {
  return typeof v === "string" && v in RUN_KIND_LABELS;
}

/** The finished runs in the Status sensor's `run_log`, oldest first. Entries
 * that aren't runs, or that can't be read, are left out. */
function loggedRuns(view: StatusView): PopupRun[] {
  const log = view.attributes.run_log;
  if (!Array.isArray(log)) return [];
  const runs: PopupRun[] = [];
  for (const entry of log as Record<string, unknown>[]) {
    if (!entry || !isRunKind(entry.kind)) continue;
    const start = time(entry.start);
    const end = time(entry.end);
    if (start === undefined || end === undefined) continue;
    const notClearingAt = time(entry.not_clearing_at);
    runs.push({
      kind: entry.kind,
      status: notClearingAt === undefined ? entry.kind : "not_clearing",
      start,
      end,
      notClearingAt,
      peak: typeof entry.peak === "number" ? entry.peak : undefined,
      endReason: typeof entry.end_reason === "string" ? entry.end_reason : undefined,
      decision: typeof entry.decision === "string" ? entry.decision : undefined,
    });
  }
  return runs.sort((a, b) => a.start - b.start);
}

/** A stretch of hands off from the run log; `end` undefined while it lasts. */
interface HandsOff {
  start: number;
  end?: number;
}

/** The hands-off stretches in the Status sensor's `run_log`, oldest first. */
function handsOffStretches(view: StatusView): HandsOff[] {
  const log = view.attributes.run_log;
  if (!Array.isArray(log)) return [];
  const stretches: HandsOff[] = [];
  for (const entry of log as Record<string, unknown>[]) {
    if (!entry || entry.kind !== "hands_off") continue;
    const start = time(entry.start);
    if (start === undefined) continue;
    stretches.push({ start, end: time(entry.end) });
  }
  return stretches.sort((a, b) => a.start - b.start);
}

/** Where a run's band starts: its start, cut to the window (it may have begun
 * before the 24 hours), as hands-off stretches are. */
function shownFrom(run: { start: number }, now: number): number {
  return Math.max(run.start, now - WINDOW_MS);
}

/** The id of the hatching pattern that hands-off stretches are filled with. */
const HATCH = "mhc-hands-off-hatch";

/** The running run, from the Status sensor's attributes. */
function runningRun(view: StatusView): PopupRun | undefined {
  if (!view.running) return undefined;
  const start = time(view.attributes.started_at);
  if (start === undefined) return undefined;
  const kind: RunKind =
    view.value === "humid" ? "humid" : view.value === "manual" ? "manual" : "shower";
  return {
    kind,
    status: view.value,
    start,
    peak: attrNumber(view, "peak_humidity"),
    notClearingAt: time(view.attributes.not_clearing_at),
  };
}

/** The reading in force at `t`: the last one at or before it. */
function readingAt(points: Reading[], t: number): Reading {
  let found: Reading = null;
  for (const p of points) {
    if (p && p.t > t) break;
    found = p;
  }
  return found;
}

/** What the card hands the popup: its Status sensor and the settings its names
 * come from. */
export interface HistoryParams {
  statusId: string;
  settings: CardNameSettings;
}

/** A run's name in the run list. */
function runName(run: PopupRun): string {
  const name = RUN_KIND_LABELS[run.kind];
  return run.status === "not_clearing" ? `${name} · not clearing` : name;
}

/** A run's name at time `t` in the tooltip: a shower run is "not clearing"
 * only from when it went not clearing. */
function runNameAt(run: PopupRun, t: number): string {
  const name = RUN_KIND_LABELS[run.kind];
  return run.notClearingAt !== undefined && t >= run.notClearingAt ? `${name} · not clearing` : name;
}

/** Opens the history popup for a card, through Home Assistant's dialog manager. */
export function openHistory(from: HTMLElement, params: HistoryParams) {
  from.dispatchEvent(
    new CustomEvent("show-dialog", {
      detail: {
        dialogTag: HISTORY_DIALOG,
        dialogImport: () => Promise.resolve(),
        dialogParams: params,
      },
      bubbles: true,
      composed: true,
    }),
  );
}

class MeiHumidityControlHistory extends LitElement {
  static properties = {
    hass: { attribute: false },
    _params: { state: true },
    _hoverT: { state: true },
    _pointed: { state: true },
  };

  hass?: HomeAssistant;
  private _params?: HistoryParams;
  /** The time the pointer is over on the graph, if it is. */
  private _hoverT?: number;
  /** The run whose row the pointer is over, if it is. */
  private _pointed?: PopupRun;
  private _humidity = new Series();
  private _reference = new Series();
  /** Counts openings, so a history read for an earlier one is dropped. */
  private _opening = 0;
  private _timer?: number;

  /** Called by Home Assistant's dialog manager. */
  async showDialog(params: HistoryParams) {
    this._params = params;
    this._hoverT = undefined;
    this._pointed = undefined;
    this._humidity = new Series();
    this._reference = new Series();
    void this._readHistory(++this._opening);
    window.clearInterval(this._timer);
    // "now" and the running run's minutes move on without a state change.
    this._timer = window.setInterval(() => this.requestUpdate(), TICK_MS);
    await this.updateComplete;
    const dialog = this.renderRoot.querySelector("dialog");
    if (dialog && !dialog.open) dialog.showModal();
  }

  /** Called by Home Assistant's dialog manager, e.g. on Back. */
  closeDialog() {
    this.renderRoot.querySelector("dialog")?.close();
    return true;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
  }

  private get _view(): StatusView | undefined {
    if (!this._params || !this.hass) return undefined;
    return readStatus(this.hass.states[this._params.statusId], Date.now());
  }

  /** Reads the day's history once, on opening. Without a recorder the graph
   * fills from live readings instead. */
  private async _readHistory(opening: number) {
    const view = this._view;
    if (!view || !this.hass) return;
    const humidity = sensor(view, "humidity_sensor");
    const reference = sensor(view, "reference_sensor");
    const ids = [humidity, reference].filter((id): id is string => !!id);
    if (!ids.length) return;
    const now = Date.now();
    try {
      const history = await readHistory(this.hass, ids, now - WINDOW_MS, now);
      if (opening !== this._opening) return;
      if (humidity) this._humidity.set(history[humidity]);
      if (reference) this._reference.set(history[reference]);
      this.requestUpdate();
    } catch (err) {
      // No recorder, or no access: the graph fills from live readings instead.
      console.warn("mei-humidity-control-card: could not read history", err);
    }
  }

  protected willUpdate() {
    const view = this._view;
    if (!view || !this.hass) return;
    const humidity = sensor(view, "humidity_sensor");
    const reference = sensor(view, "reference_sensor");
    if (humidity) this._humidity.push(this.hass, humidity);
    if (reference) this._reference.push(this.hass, reference);
  }

  private _closed() {
    this._params = undefined;
    window.clearInterval(this._timer);
    this.dispatchEvent(
      new CustomEvent("dialog-closed", {
        detail: { dialog: HISTORY_DIALOG },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _close() {
    this.closeDialog();
  }

  private _time(t: number): string {
    return new Date(t).toLocaleTimeString(this.hass?.language, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  private _pointerMove(ev: PointerEvent, from: number) {
    const box = (ev.currentTarget as Element).getBoundingClientRect();
    if (!box.width) return;
    const f = Math.max(0, Math.min(1, (ev.clientX - box.left) / box.width));
    this._hoverT = from + f * WINDOW_MS;
  }

  private _pointerLeave() {
    this._hoverT = undefined;
  }

  /** Hovering a row points at its run on the graph: the run's band is marked
   * and the cursor and tooltip sit in its middle. */
  private _pointAt(run: PopupRun | undefined, now: number) {
    this._pointed = run;
    this._hoverT = run ? (shownFrom(run, now) + (run.end ?? now)) / 2 : undefined;
  }

  protected render() {
    const view = this._view;
    if (!view || !this._params || !this.hass) return nothing;
    this.setAttribute("status", view.value);
    const names = cardNames(this.hass, this._params.settings, view);
    const now = Date.now();
    const from = now - WINDOW_MS;
    this._humidity.trim(from);
    this._reference.trim(from);

    const running = runningRun(view);
    const runs = [...loggedRuns(view), ...(running ? [running] : [])];
    // Hands-off stretches, cut to the window (one may have begun days ago).
    const handsOff = handsOffStretches(view)
      .map((h) => ({ start: shownFrom(h, now), end: h.end ?? now }))
      .filter((h) => h.end > h.start);
    const stop = running ? attrNumber(view, "stop_target") : undefined;
    const humidityNow = view.greyedBecause === "humidity unavailable" ? undefined : view.humidity;

    const chart = humidityChart({
      from,
      to: now,
      width: W,
      height: H,
      humidity: this._humidity.points,
      reference: this._reference.points,
      referencePaused: view.referencePaused,
      stop,
      stopFrom: running?.start,
      include: humidityNow === undefined ? [] : [humidityNow],
    });

    const grid: number[] = [];
    for (let v = Math.ceil(chart.lo / GRID_STEP) * GRID_STEP; v <= chart.hi; v += GRID_STEP) grid.push(v);
    const marks: number[] = [];
    for (let h = HISTORY_HOURS; h > 0; h -= MARK_HOURS) marks.push(now - h * 60 * 60 * 1000);

    return html`<dialog
      aria-label=${`${names.title} humidity history`}
      @close=${this._closed}
    >
      <header>
        <button class="close" aria-label="Close" title="Close" @click=${this._close}>×</button>
        <div class="title">
          <h2>${names.title}</h2>
          <div class="sub">Humidity, last ${HISTORY_HOURS} hours</div>
        </div>
        <div class="now">
          <div class="value">${humidityNow === undefined ? "–" : `${Math.round(humidityNow)}%`}</div>
          <div class="state">${view.label}${running ? ` · ${minutes(now - running.start)}` : ""}</div>
        </div>
      </header>
      <div class="chart">
        <div class="plot">
          <svg
            viewBox="0 0 ${W} ${H}"
            preserveAspectRatio="none"
            role="img"
            aria-label=${`${names.title} humidity over the last ${HISTORY_HOURS} hours`}
            @pointermove=${(ev: PointerEvent) => this._pointerMove(ev, from)}
            @pointerleave=${this._pointerLeave}
          >
            <defs>
              <pattern id=${HATCH} patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate(45)">
                <line class="hatch" x1="0" y1="0" x2="0" y2="10"></line>
              </pattern>
            </defs>
            ${grid.map((v) => svg`<line class="grid" x1="0" x2=${W} y1=${chart.y(v)} y2=${chart.y(v)}></line>`)}
            ${handsOff.map(
              (h) => svg`<rect
                class="hands-off"
                x=${chart.x(h.start)}
                y="0"
                width=${Math.max(Number(chart.x(h.end)) - Number(chart.x(h.start)), 0)}
                height=${H}
                fill="url(#${HATCH})"
                aria-label="hands off"
              ></rect>`,
            )}
            ${runs.map((run) => this._band(run, chart.x, now, this._samePointed(run)))}
            ${chart.stopLine}
            ${chart.lines}
            ${this._hoverT === undefined
              ? nothing
              : svg`<line class="cursor" x1=${chart.x(this._hoverT)} x2=${chart.x(this._hoverT)} y1="0" y2=${H}></line>`}
          </svg>
          ${handsOff.map(
            (h) =>
              html`<span class="hands-off-label" style="left:${((h.start - from) / WINDOW_MS) * 100}%"
                >hands off</span
              >`,
          )}
          <div class="scale" aria-hidden="true">
            ${grid.map((v) => html`<span style="top:${(Number(chart.y(v)) / H) * 100}%">${v}%</span>`)}
          </div>
          ${this._tooltip(names, runs, now)}
        </div>
        <div class="marks" aria-hidden="true">
          ${marks.map(
            (t, i) =>
              html`<span class=${i % 2 ? "minor" : ""} style="left:${((t - from) / WINDOW_MS) * 100}%"
                >${this._time(t)}</span
              >`,
          )}
          <span class="end">now</span>
        </div>
      </div>
      <div class="keys">
        <span class="key-humidity">— ${names.title}</span>
        ${names.reference
          ? html`<span class="key-reference">— ${names.reference} (reference)</span>`
          : nothing}
        ${stop !== undefined
          ? html`<span class="key-stop">- - stop at ${Math.round(stop)}%</span>`
          : nothing}
      </div>
      <h3>Runs in the last ${HISTORY_HOURS} hours</h3>
      ${runs.length
        ? html`<ul>
            ${[...runs].reverse().map((run) => this._row(run, now))}
          </ul>`
        : html`<p class="empty">No runs in the last ${HISTORY_HOURS} hours</p>`}
    </dialog>`;
  }

  /** A run's shading on the graph, in its status colour. A shower run that
   * went not clearing is shaded as a shower run up to then and red after. */
  private _band(run: PopupRun, x: (t: number) => string, now: number, pointed: boolean) {
    const end = run.end ?? now;
    const split = run.notClearingAt;
    const x1 = Number(x(shownFrom(run, now)));
    const x2 = Number(x(split ?? end));
    const label = `${RUN_KIND_LABELS[run.kind]}, ${run.end === undefined ? "running" : "ended"}`;
    const classes = `${run.end === undefined ? "running" : ""} ${pointed ? "pointed" : ""}`;
    return svg`<rect
      class="run status-${split === undefined ? run.status : run.kind} ${classes}"
      x=${x1}
      y="0"
      width=${Math.max(x2 - x1, 0)}
      height=${H}
      aria-label=${label}
    ></rect>${split === undefined
      ? nothing
      : svg`<rect
          class="not-clearing status-not_clearing ${classes}"
          x=${x2}
          y="0"
          width=${Math.max(Number(x(end)) - x2, 0)}
          height=${H}
          aria-label=${`${RUN_KIND_LABELS[run.kind]}, not clearing`}
        ></rect>`}`;
  }

  /** A run's row in the run list: start, kind, length, peak and how it ended. */
  private _row(run: PopupRun, now: number) {
    const length = minutes((run.end ?? now) - run.start);
    const details = [run.end === undefined ? `${length} so far` : length];
    if (run.peak !== undefined) details.push(`peak ${Math.round(run.peak)}%`);
    const reason = run.endReason && (END_REASON_LABELS[run.endReason] ?? run.endReason);
    return html`<li
      class="status-${run.status}"
      title=${run.decision ?? nothing}
      @pointerenter=${() => this._pointAt(run, now)}
      @pointerleave=${() => this._pointAt(undefined, now)}
    >
      <span class="start">${this._time(run.start)}</span>
      <span class="dot"></span>
      <span class="what"
        ><span class="kind">${runName(run)}</span>
        <span class="details">· ${details.join(" · ")}</span></span
      >
      <span class="end"
        >${run.end === undefined
          ? html`<span class="running">running</span>`
          : reason
            ? `ended: ${reason}`
            : nothing}</span
      >
    </li>`;
  }

  /** Whether `run` is the run whose row the pointer is over. Runs are rebuilt
   * on every render, so they are matched by kind and start. */
  private _samePointed(run: PopupRun): boolean {
    const p = this._pointed;
    return !!p && p.kind === run.kind && p.start === run.start;
  }

  /** The readings and run at the time the pointer is over. */
  private _tooltip(names: CardNames, runs: PopupRun[], now: number) {
    const t = this._hoverT;
    if (t === undefined) return nothing;
    const humidity = readingAt(this._humidity.points, t);
    const reference = names.reference ? readingAt(this._reference.points, t) : null;
    const run = runs.find((r) => t >= r.start && t <= (r.end ?? now));
    const left = ((t - (now - WINDOW_MS)) / WINDOW_MS) * 100;
    return html`<div
      class="tooltip ${left > 60 ? "left" : ""}"
      role="tooltip"
      style="left:${left}%"
    >
      <div><b>${this._time(t)}</b> · ${humidity ? `${Math.round(humidity.v)}%` : "–"}</div>
      ${names.reference
        ? html`<div>${names.reference} ${reference ? `${Math.round(reference.v)}%` : "–"}</div>`
        : nothing}
      ${run ? html`<div class="run-name status-${run.status}">${runNameAt(run, t)}</div>` : nothing}
    </div>`;
  }

  static styles = [
    statusColors,
    humidityChartStyles,
    css`
      dialog {
        width: min(860px, calc(100vw - 32px));
        max-width: none;
        max-height: calc(100vh - 32px);
        box-sizing: border-box;
        padding: 0 0 16px;
        border: none;
        border-radius: var(--ha-dialog-border-radius, 24px);
        background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
        color: var(--primary-text-color);
        font-family: var(--ha-font-family-body, inherit);
        overflow: auto;
      }
      dialog::backdrop {
        background: var(--ha-dialog-scrim-color, rgba(0, 0, 0, 0.32));
      }
      /* Full screen on a phone, as Home Assistant's own dialogs. */
      @media (max-width: 450px), (max-height: 500px) {
        dialog {
          width: 100vw;
          height: 100vh;
          max-height: none;
          margin: 0;
          border-radius: 0;
        }
      }
      header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px 4px;
      }
      .close {
        width: 44px;
        height: 44px;
        flex: none;
        border: 0;
        border-radius: 50%;
        background: none;
        color: inherit;
        font-size: 24px;
        cursor: pointer;
      }
      .close:hover {
        background: color-mix(in srgb, currentColor 8%, transparent);
      }
      .title {
        flex: 1;
        min-width: 0;
      }
      h2 {
        margin: 0;
        font-size: 20px;
        font-weight: 500;
        line-height: 1.2;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sub {
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      .now {
        text-align: right;
      }
      .now .value {
        font-size: 24px;
        font-weight: 700;
        line-height: 1.1;
      }
      .now .state {
        font-size: 12px;
        font-weight: 600;
        color: var(--mhc-text);
      }
      .chart {
        margin: 8px 16px 0;
        padding-left: 36px;
      }
      .plot {
        position: relative;
      }
      .grid {
        stroke: var(--divider-color, rgba(0, 0, 0, 0.12));
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .scale span {
        position: absolute;
        left: -36px;
        width: 30px;
        transform: translateY(-50%);
        text-align: right;
        font-size: 11px;
        color: var(--secondary-text-color);
      }
      svg {
        display: block;
        width: 100%;
        height: 260px;
        overflow: visible;
      }
      .run,
      .not-clearing {
        fill-opacity: 0.25;
      }
      .run.running,
      .not-clearing.running {
        fill-opacity: 0.35;
      }
      .run.pointed,
      .not-clearing.pointed {
        fill-opacity: 0.55;
      }
      .status-shower {
        --mhc-run: var(--mhc-shower);
      }
      .status-humid {
        --mhc-run: var(--mhc-humid);
      }
      .status-manual {
        --mhc-run: var(--mhc-manual);
      }
      .status-not_clearing {
        --mhc-run: var(--mhc-not-clearing);
      }
      .run,
      .not-clearing {
        fill: var(--mhc-run);
      }
      .hatch {
        stroke: var(--mhc-hands-off);
        stroke-opacity: 0.3;
        stroke-width: 3;
      }
      .hands-off-label {
        position: absolute;
        top: 4px;
        margin-left: 4px;
        pointer-events: none;
        font-size: 11px;
        white-space: nowrap;
        color: color-mix(in oklab, var(--mhc-hands-off) 60%, var(--secondary-text-color));
      }
      .cursor {
        stroke: var(--secondary-text-color, #727272);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
      }
      .tooltip {
        position: absolute;
        top: 8px;
        margin-left: 12px;
        pointer-events: none;
        padding: 6px 9px;
        border-radius: 8px;
        background: var(--card-background-color, #fff);
        border: 1px solid var(--divider-color, #ccc);
        font-size: 12px;
        line-height: 1.4;
        white-space: nowrap;
      }
      .tooltip.left {
        transform: translateX(-100%);
        margin-left: -12px;
      }
      .run-name {
        font-weight: 600;
        color: color-mix(in oklab, var(--mhc-run) 50%, var(--primary-text-color));
      }
      .marks {
        position: relative;
        height: 16px;
        margin-top: 4px;
        font-size: 11px;
        color: var(--secondary-text-color);
      }
      .marks span {
        position: absolute;
        transform: translateX(-50%);
        white-space: nowrap;
      }
      .marks span:first-child {
        transform: none;
      }
      .marks .end {
        right: 0;
        transform: none;
      }
      .keys {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 16px;
        padding: 8px 24px 0;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .key-humidity {
        color: var(--mhc-text);
      }
      .key-stop {
        color: var(--mhc-stop-color, var(--success-color, #43a047));
      }
      h3 {
        margin: 16px 24px 4px;
        font-size: 14px;
        font-weight: 500;
      }
      .empty {
        margin: 4px 24px;
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0 16px;
      }
      li {
        display: grid;
        grid-template-columns: 48px 10px minmax(0, 1fr) auto;
        gap: 10px;
        align-items: center;
        padding: 8px;
        border-top: 1px solid var(--divider-color, #e0e0e0);
        font-size: 14px;
      }
      li[title] {
        cursor: default;
      }
      li:hover {
        background: color-mix(in srgb, var(--mhc-run) 10%, transparent);
      }
      .start {
        color: var(--secondary-text-color);
        font-variant-numeric: tabular-nums;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: var(--mhc-run);
      }
      .kind {
        font-weight: 600;
      }
      .details,
      li .end {
        font-size: 13px;
        color: var(--secondary-text-color);
      }
      .running {
        font-weight: 600;
        color: color-mix(in oklab, var(--mhc-run) 50%, var(--primary-text-color));
      }
      @media (max-width: 450px) {
        .marks .minor {
          display: none;
        }
        li {
          grid-template-columns: 44px 10px minmax(0, 1fr);
        }
        li .end {
          grid-column: 3;
        }
      }
    `,
  ];
}

if (!customElements.get(HISTORY_DIALOG)) {
  customElements.define(HISTORY_DIALOG, MeiHumidityControlHistory);
}
