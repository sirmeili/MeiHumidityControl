import type { TemplateResult } from "lit";

import { renderLine } from "./line";
import type { StatusView } from "./status";

export type Layout = (name: string, view: StatusView) => TemplateResult;

/** The layouts the card can show; the editor offers these. #16 adds gauge, #17 graph. */
export const LAYOUTS: Record<string, { label: string; render: Layout }> = {
  line: { label: "Line", render: renderLine },
};

export const DEFAULT_LAYOUT = "line";
