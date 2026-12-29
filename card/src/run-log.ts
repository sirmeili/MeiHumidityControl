// The runs the history popup draws: the finished runs and hands-off stretches
// in the Status sensor's `run_log` attribute, and the running run from its
// other attributes.

import { time } from "./humidity-chart";
import { attrNumber, isRunStatus, type RunStatus, type StatusView } from "./status";

/** A run's kind, as the run log names it. */
export type RunKind = "shower" | "humid" | "manual";

export const RUN_KIND_LABELS: Record<RunKind, string> = {
  shower: "Shower run",
  humid: "Humid run",
  manual: "Manual run",
};

/** The kind of run each running status is: a not clearing run is a shower run. */
export const RUN_STATUS_KINDS: Record<RunStatus, RunKind> = {
  shower: "shower",
  humid: "humid",
  manual: "manual",
  not_clearing: "shower",
};

/** Why a run ended, as the run log names it. */
export type EndReason =
  | "settled"
  | "back_to_reference"
  | "not_helping"
  | "not_clear_in_time"
  | "time_up"
  | "extra_time_up"
  | "overall_cap"
  | "stopped"
  | "turned_off_by_hand"
  | "hands_off"
  | "became_humid"
  | "became_shower";

/** What an end reason says in the run list: "ended: <words>". */
export const END_REASON_LABELS: Record<EndReason, string> = {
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
  status: RunStatus;
  start: number;
  /** When it ended; undefined while it is running. */
  end?: number;
  peak?: number;
  /** A finished run's end reason. */
  endReason?: EndReason;
  /** A finished run's decision text. */
  decision?: string;
  /** When a shower run went not clearing, if it did and the time is known. */
  notClearingAt?: number;
}

/** A stretch of hands off from the run log; `end` undefined while it lasts. */
export interface HandsOff {
  start: number;
  end?: number;
}

/** What the run log holds, each oldest first. */
export interface RunLog {
  runs: PopupRun[];
  handsOff: HandsOff[];
}

/** One run log entry: a finished run, a hands-off stretch, or nothing for one
 * that can't be read. */
type LogEntry = { run: PopupRun } | { handsOff: HandsOff } | undefined;

function isRunKind(v: unknown): v is RunKind {
  return typeof v === "string" && v in RUN_KIND_LABELS;
}

function isEndReason(v: unknown): v is EndReason {
  return typeof v === "string" && v in END_REASON_LABELS;
}

function parseEntry(entry: Record<string, unknown> | null): LogEntry {
  if (!entry) return undefined;
  const start = time(entry.start);
  if (start === undefined) return undefined;
  const end = time(entry.end);
  if (entry.kind === "hands_off") return { handsOff: { start, end } };
  if (!isRunKind(entry.kind) || end === undefined) return undefined;
  const notClearingAt = time(entry.not_clearing_at);
  return {
    run: {
      kind: entry.kind,
      status: notClearingAt === undefined ? entry.kind : "not_clearing",
      start,
      end,
      notClearingAt,
      peak: typeof entry.peak === "number" ? entry.peak : undefined,
      endReason: isEndReason(entry.end_reason) ? entry.end_reason : undefined,
      decision: typeof entry.decision === "string" ? entry.decision : undefined,
    },
  };
}

/** The finished runs and hands-off stretches in the Status sensor's
 * `run_log`. Entries that can't be read are left out. */
export function readRunLog(view: StatusView): RunLog {
  const log = view.attributes.run_log;
  const runs: PopupRun[] = [];
  const handsOff: HandsOff[] = [];
  if (Array.isArray(log)) {
    for (const entry of log as (Record<string, unknown> | null)[]) {
      const parsed = parseEntry(entry);
      if (parsed && "run" in parsed) runs.push(parsed.run);
      else if (parsed) handsOff.push(parsed.handsOff);
    }
  }
  const byStart = (a: { start: number }, b: { start: number }) => a.start - b.start;
  return { runs: runs.sort(byStart), handsOff: handsOff.sort(byStart) };
}

/** The running run, from the Status sensor's attributes. */
export function runningRun(view: StatusView): PopupRun | undefined {
  if (!view.running || !isRunStatus(view.value)) return undefined;
  const start = time(view.attributes.started_at);
  if (start === undefined) return undefined;
  return {
    kind: RUN_STATUS_KINDS[view.value],
    status: view.value,
    start,
    peak: attrNumber(view, "peak_humidity"),
    notClearingAt: time(view.attributes.not_clearing_at),
  };
}
