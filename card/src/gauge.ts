// The gauge layout: the bathroom's humidity on a bar against the reference and
// the level the room is clear at, with the controls for the current state at the bottom.

import { css, html, nothing, type TemplateResult } from "lit";

import type { LayoutContext } from "./controls";
import { fanIcon } from "./line";
import type { CardNames } from "./names";
import { PAUSED_NOTE, referencePausedByText, type StatusView } from "./status";

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function at(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const t = Date.parse(value);
  return Number.isNaN(t) ? undefined : t;
}

/** "18m", "62m": minutes only, to keep the chip short. */
function short(ms: number): string {
  return `${Math.max(0, Math.round(ms / 60000))}m`;
}

const pct = (v: number) => `${Math.round(v)}%`;

/** The chip: the status, with the time left in a manual run or the run's time so far.
 * Not clearing reads "Alert 62m" (the mockup's), short enough to leave the name room. */
function chip(view: StatusView, now: number): string {
  if (view.greyed || !view.running) return view.label;
  const a = view.attributes;
  const endsBy = at(a.ends_by);
  const startedAt = at(a.started_at);
  if (view.value === "manual" && endsBy !== undefined) return `${view.label} ${short(endsBy - now)}`;
  const label = view.value === "not_clearing" ? "Alert" : view.label;
  if (startedAt !== undefined) return `${label} ${short(now - startedAt)}`;
  return view.label;
}

export function renderGauge(names: CardNames, view: StatusView, ctx: LayoutContext): TemplateResult {
  const now = Date.now();
  const a = view.attributes;
  const humidity = view.humidity;
  const reference = num(a.reference_humidity);
  const stop = num(a.stop_target);
  const peak = num(a.peak_humidity);
  // Without a reference, the run's peak is the other landmark.
  const mark = reference ?? (view.running ? peak : undefined);
  const markLabel = reference !== undefined ? (names.reference ?? "Reference") : "Peak";
  // The legend's short label: the note already names the reference, and a long
  // name would wrap the legend past the card's rows.
  const markShort = reference !== undefined ? "Ref" : "Peak";
  // The bar's screen-reader label: the reference's name as the card resolved it
  // (a user's "Bed" stays "Bed"); the peak is a plain word mid-sentence.
  const markSpoken = reference !== undefined ? markLabel : "peak";

  const values = [humidity, mark, stop].filter((v): v is number => v !== undefined);
  const lo = Math.max(0, Math.min(40, Math.floor(Math.min(...values, 100) - 5)));
  const hi = Math.min(100, Math.max(90, Math.ceil(Math.max(...values, 0) + 5)));
  const x = (v: number) => `${(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100).toFixed(1)}%`;

  let note = "";
  // The paused note's tooltip says what is pausing the reference.
  let noteTitle: string | undefined;
  if (view.greyedBecause) note = view.greyedBecause;
  else if (view.referencePaused) {
    note = PAUSED_NOTE;
    noteTitle = referencePausedByText(view);
  }
  else if (humidity !== undefined && reference !== undefined) {
    const gap = Math.round(humidity - reference);
    note = `${gap >= 0 ? "+" : "−"}${Math.abs(gap)} vs ${markLabel}`;
  } else if (view.running && peak !== undefined) note = `peak ${pct(peak)}`;

  return html`
    <div class="gauge">
      <div class="head">
        <div class="who">
          ${fanIcon(view.running && !view.greyed, 20)}
          <span class="name">${names.title}</span>
        </div>
        <span class="chip">${chip(view, now)}</span>
      </div>
      <div class="body">
        <div class="reading">
          <span class="big">${humidity === undefined ? "—" : pct(humidity)}</span>
          <span class="note" title=${noteTitle ?? note}>${note}</span>
        </div>
        <div class="bar" role="img" aria-label=${barLabel(humidity, mark, markSpoken, stop)}>
          ${humidity === undefined ? nothing : html`<div class="fill" style="width:${x(humidity)}"></div>`}
          ${mark === undefined
            ? nothing
            : html`<div class="tick mark ${view.referencePaused ? "paused" : ""}" style="left:${x(mark)}"></div>`}
          ${stop === undefined ? nothing : html`<div class="tick stop" style="left:${x(stop)}"></div>`}
        </div>
        <div class="legend">
          <span>${mark === undefined ? "" : `${markShort} ${pct(mark)}`}</span>
          <span class="stop">${stop === undefined ? "" : `Clear at ${pct(stop)}`}</span>
        </div>
      </div>
      ${ctx.controls.length
        ? html`<div class="controls">
            ${ctx.controls.map(
              (c) => html`<button
                type="button"
                title=${c.title}
                @click=${(e: Event) => {
                  e.stopPropagation();
                  ctx.call(c);
                }}
              >
                ${c.label}
              </button>`,
            )}
          </div>`
        : nothing}
    </div>
  `;
}

function barLabel(
  humidity: number | undefined,
  mark: number | undefined,
  markLabel: string,
  stop: number | undefined,
): string {
  const parts = [humidity === undefined ? "Humidity unknown" : `Humidity ${pct(humidity)}`];
  if (mark !== undefined) parts.push(`${markLabel} ${pct(mark)}`);
  if (stop !== undefined) parts.push(`clear at ${pct(stop)}`);
  return parts.join(", ");
}

export const gaugeStyles = css`
  .gauge {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    box-sizing: border-box;
    height: 100%;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .who svg {
    flex: none;
  }
  .gauge .name {
    font-size: 14px;
    font-weight: 500;
    color: var(--primary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip {
    flex: none;
    font-size: 12px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--mhc-soft);
    color: var(--mhc-text);
    white-space: nowrap;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .reading {
    display: flex;
    /* Centred, not on the baseline: a 2-line note then fits beside the number
       instead of making the row taller. */
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .big {
    flex: none;
    font-size: 28px;
    line-height: 32px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: var(--primary-text-color);
  }
  .note {
    min-width: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--secondary-text-color);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .bar {
    position: relative;
    height: 8px;
    border-radius: 4px;
    margin-top: 4px;
    background: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 4px;
    background: var(--mhc-color);
  }
  .tick {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    margin-left: -1px;
    border-radius: 1px;
  }
  .tick.mark {
    background: var(--primary-text-color);
  }
  .tick.mark.paused {
    opacity: 0.35;
  }
  .tick.stop {
    background: var(--success-color, #43a047);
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
  .legend span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .legend .stop {
    color: var(--success-color, #43a047);
  }
  :host([greyed]) .body,
  :host([greyed]) .who .name {
    opacity: 0.6;
  }
  .controls {
    display: flex;
    gap: 8px;
    margin-top: auto;
  }
  .controls button {
    flex: 1;
    min-width: 0;
    height: 36px;
    border-radius: 10px;
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
    background: var(--secondary-background-color, transparent);
    color: var(--primary-text-color);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .controls button:hover {
    background: color-mix(in srgb, var(--mhc-color) 15%, var(--secondary-background-color, transparent));
  }
  .controls button:focus-visible {
    outline: 2px solid var(--mhc-color);
    outline-offset: 1px;
  }
`;
