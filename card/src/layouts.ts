import type { TemplateResult } from "lit";

import { renderGraph } from "./graph";
import type { HomeAssistant } from "./hass";
import { renderLine } from "./line";
import type { StatusView } from "./status";

export type Layout = (name: string, view: StatusView, hass: HomeAssistant) => TemplateResult;

/** The layouts the card can show; the editor offers these. #16 adds gauge.
 * `rows` is the card's height in dashboard grid rows. */
export const LAYOUTS: Record<string, { label: string; render: Layout; rows: number }> = {
  line: { label: "Line", render: renderLine, rows: 1 },
  graph: { label: "Graph (last hour)", render: renderGraph, rows: 3 },
};

export const DEFAULT_LAYOUT = "line";
