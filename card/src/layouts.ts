import type { TemplateResult } from "lit";

import type { LayoutContext } from "./controls";
import { renderGauge } from "./gauge";
import { renderLine } from "./line";
import type { StatusView } from "./status";

export type Layout = (name: string, view: StatusView, ctx: LayoutContext) => TemplateResult;

/** The layouts the card can show; the editor offers these. `rows` is the card's
 * height in dashboard grid rows. #17 adds graph. */
export const LAYOUTS: Record<string, { label: string; render: Layout; rows: number }> = {
  line: { label: "Line", render: renderLine, rows: 1 },
  gauge: { label: "Gauge", render: renderGauge, rows: 3 },
};

export const DEFAULT_LAYOUT = "line";
