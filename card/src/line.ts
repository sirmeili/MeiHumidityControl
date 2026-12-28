// The line layout: a tile with the fan icon, the helper's name and one line
// saying what it is doing and why.

import { css, html, svg, type TemplateResult } from "lit";

import type { CardNames } from "./names";
import { referencePausedByText, statusLine, type StatusView } from "./status";

export const fanIcon = (spinning: boolean, size: number) => html`
  <svg
    width=${size}
    height=${size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="var(--mhc-color)"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    ${svg`<g class=${spinning ? "spin" : ""}>
      <circle cx="12" cy="12" r="2"></circle>
      <path d="M12 10c0-4 1-7 4-7s2 4-2 7"></path>
      <path d="M13.7 13c3.5 2 5.6 4.3 4.1 6.9s-4.5-.4-4.9-4.9"></path>
      <path d="M10.3 13c-3.5 2-6.5 2.7-8 .1s2.4-3.8 6.5-2"></path>
    </g>`}
  </svg>
`;

export function renderLine(names: CardNames, view: StatusView): TemplateResult {
  const line = statusLine(view);
  // The tooltip adds what is pausing the reference, which the line leaves out.
  const pausedBy = referencePausedByText(view);
  const title = pausedBy ? `${line}\n${pausedBy}` : line;
  return html`
    <div class="line">
      <div class="icon">${fanIcon(view.running && !view.greyed, 24)}</div>
      <div class="text">
        <div class="name">${names.title}</div>
        <div class="status" title=${title}>${line}</div>
      </div>
    </div>
  `;
}

// One grid row is 56px, 54px inside the card's border: a 36px icon or the two
// text lines (20px + 16px), with 9px above and below (#29).
export const lineStyles = css`
  .line {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 12px;
  }
  .icon {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 50%;
    background: var(--mhc-soft);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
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
  .status {
    font-size: 12px;
    line-height: 16px;
    color: var(--secondary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  :host([greyed]) .text {
    opacity: 0.6;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .spin {
    animation: spin 2.4s linear infinite;
    transform-origin: 12px 12px;
  }
  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
`;
