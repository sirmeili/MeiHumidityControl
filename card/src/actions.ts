// What tap, hold and double tap do on the card (`tap_action`, `hold_action`,
// `double_tap_action`): Home Assistant's standard actions, sent up through its
// card action event, or History, which the card handles itself.

/** A gesture on the card, as Home Assistant names it in its card action event. */
export type Gesture = "tap" | "hold" | "double_tap";

/** An action in the card's config: `{ action: "history" }` or one of Home
 * Assistant's (`more-info`, `toggle`, `navigate`, `url`, `perform-action`,
 * `assist`, `none`) with its own keys. */
export interface ActionConfig {
  action: string;
  [key: string]: unknown;
}

export interface ActionSettings {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

/** The card's own action: opens the history popup. */
export const HISTORY_ACTION = "history";

/** Home Assistant's action that does nothing. */
export const NO_ACTION = "none";

export const GESTURES: Gesture[] = ["tap", "hold", "double_tap"];

export const DEFAULT_ACTIONS: Record<Gesture, ActionConfig> = {
  tap: { action: HISTORY_ACTION },
  hold: { action: "more-info" },
  double_tap: { action: NO_ACTION },
};

export const actionKey = (gesture: Gesture) => `${gesture}_action` as const;

/** The action set for `gesture`, or its default. */
export function actionFor(config: ActionSettings, gesture: Gesture): ActionConfig {
  return config[actionKey(gesture)] ?? DEFAULT_ACTIONS[gesture];
}

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 250;

/** Tells tap, hold and double tap apart on the card's `ha-card`. Presses that
 * start on a button (the Gauge layout's controls) are the button's alone. A
 * tap waits for a possible second tap only while double tap does something. */
export class GestureHandler {
  private _holdTimer?: number;
  private _held = false;
  private _tapTimer?: number;

  constructor(
    private readonly _run: (gesture: Gesture) => void,
    private readonly _doubleTapEnabled: () => boolean,
  ) {}

  pointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0 || fromButton(ev)) return;
    this._held = false;
    window.clearTimeout(this._holdTimer);
    this._holdTimer = window.setTimeout(() => {
      this._held = true;
      this._run("hold");
    }, HOLD_MS);
  };

  pointerEnd = () => {
    window.clearTimeout(this._holdTimer);
  };

  click = (ev: MouseEvent) => {
    if (fromButton(ev)) return;
    if (this._held) {
      this._held = false;
      return;
    }
    if (!this._doubleTapEnabled()) {
      this._run("tap");
      return;
    }
    if (this._tapTimer !== undefined) {
      window.clearTimeout(this._tapTimer);
      this._tapTimer = undefined;
      this._run("double_tap");
      return;
    }
    this._tapTimer = window.setTimeout(() => {
      this._tapTimer = undefined;
      this._run("tap");
    }, DOUBLE_TAP_MS);
  };

  /** A long press shows no context menu once it has become a hold. */
  contextMenu = (ev: Event) => {
    if (this._held) ev.preventDefault();
  };

  keyDown = (ev: KeyboardEvent) => {
    if ((ev.key === "Enter" || ev.key === " ") && !fromButton(ev)) {
      ev.preventDefault();
      this._run("tap");
    }
  };

  cancel() {
    window.clearTimeout(this._holdTimer);
    window.clearTimeout(this._tapTimer);
    this._tapTimer = undefined;
  }
}

function fromButton(ev: Event): boolean {
  return ev.composedPath().some((el) => el instanceof HTMLButtonElement);
}
