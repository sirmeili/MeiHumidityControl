import type { TemplateResult } from "lit";

import type { LayoutContext } from "./controls";
import { renderGauge } from "./gauge";
import { renderGraph } from "./graph";
import { renderLine } from "./line";
import type { StatusView } from "./status";

export type Layout = (name: string, view: StatusView, ctx: LayoutContext) => TemplateResult;

/** The layouts the card can show; the editor offers these. `rows` is the card's
 * height in dashboard grid rows. */
export const LAYOUTS: Record<string, { label: string; render: Layout; rows: number }> = {
  line: { label: "Line", render: renderLine, rows: 1 },
  gauge: { label: "Gauge", render: renderGauge, rows: 3 },
  graph: {
    label: "Graph (last hour)",
    render: (name, view, ctx) => renderGraph(name, view, ctx.hass),
    rows: 3,
  },
};

export const DEFAULT_LAYOUT = "line";
