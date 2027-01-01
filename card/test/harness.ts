// The card in a blank browser page, with a fake `hass`: a helper device, its
// status entity and a reference sensor. Tests read what the card shows.

import type { Page } from "@playwright/test";

/** The bundle the integration serves, as `npm run build` writes it. */
const BUNDLE = "../custom_components/meihumiditycontrol/frontend/mei-humidity-control-card.js";

const DEVICE_ID = "helper_device";
const STATUS_ID = "sensor.bath_fan_status";
const HUMIDITY_ID = "sensor.bath_humidity";
const REFERENCE_ID = "sensor.bedroom_humidity";

export interface HelperOptions {
  /** The device's own name, and the name the user gave it. */
  deviceName?: string | null;
  nameByUser?: string | null;
  /** The status entity's state, e.g. "idle" or "shower". */
  status?: string;
  /** Status attributes, on top of the defaults below (59% against a reference
   * of 55%). `reference_sensor: null` means the helper has no reference. */
  attributes?: Record<string, unknown>;
  /** The reference sensor's friendly name; undefined leaves it without one. */
  referenceFriendlyName?: string;
  /** Gives the device its Run, Stop and +15 min buttons, so the Gauge layout
   * shows controls. */
  buttons?: boolean;
  /** Gives the device its Manual run time number entity, with this value. */
  manualRunTime?: number;
  /** When the states were last updated; the real time by default. */
  now?: number;
}

/** A fake `hass` as plain data; the mount helpers add `callService` and `callWS`
 * in the page. */
export function helperHass(options: HelperOptions = {}) {
  const now = new Date(options.now ?? Date.now()).toISOString();
  const attributes: Record<string, unknown> = {
    humidity: 59,
    humidity_available: true,
    humidity_sensor: HUMIDITY_ID,
    reference_sensor: REFERENCE_ID,
    reference_humidity: 55,
    reference_paused: false,
    reference_paused_by: [],
    stop_target: 58,
    fan_on: false,
    updated_at: now,
    ...options.attributes,
  };
  const state = (entity_id: string, value: string, attrs: Record<string, unknown> = {}) => ({
    entity_id,
    state: value,
    attributes: attrs,
    last_changed: now,
    last_updated: now,
  });
  const states: Record<string, ReturnType<typeof state>> = {
    [STATUS_ID]: state(STATUS_ID, options.status ?? "idle", attributes),
    [HUMIDITY_ID]: state(HUMIDITY_ID, String(attributes.humidity ?? "unknown"), {
      friendly_name: "Bathroom humidity",
    }),
  };
  if (typeof attributes.reference_sensor === "string") {
    states[REFERENCE_ID] = state(
      REFERENCE_ID,
      String(attributes.reference_humidity ?? "unknown"),
      options.referenceFriendlyName === undefined
        ? {}
        : { friendly_name: options.referenceFriendlyName },
    );
  }
  const entity = (entity_id: string, translation_key: string) => ({
    entity_id,
    device_id: DEVICE_ID,
    platform: "meihumiditycontrol",
    translation_key,
  });
  const entities: Record<string, ReturnType<typeof entity>> = {
    [STATUS_ID]: entity(STATUS_ID, "status"),
  };
  if (options.buttons) {
    for (const key of ["run", "stop", "extend"]) {
      const id = `button.bath_fan_${key}`;
      entities[id] = entity(id, key);
      states[id] = state(id, "unknown");
    }
  }
  if (options.manualRunTime !== undefined) {
    const id = "number.bath_fan_manual_run_time";
    entities[id] = entity(id, "manual_run_time");
    states[id] = state(id, String(options.manualRunTime));
  }
  return {
    states,
    entities,
    devices: {
      [DEVICE_ID]: {
        id: DEVICE_ID,
        name: options.deviceName === undefined ? "Bath fan control" : options.deviceName,
        name_by_user: options.nameByUser ?? null,
      },
    },
  };
}

export type HassData = ReturnType<typeof helperHass>;

/** Card config for the helper device, with any extra keys (layout, ...). */
export function cardConfig(extra: Record<string, unknown> = {}) {
  return { type: "custom:mei-humidity-control-card", device: DEVICE_ID, ...extra };
}

async function loadBundle(page: Page) {
  await page.addScriptTag({ path: BUNDLE, type: "module" });
  await page.waitForFunction(() => !!customElements.get("mei-humidity-control-card"));
}

/** One state in a stubbed history reply: `s` the state, `lu` epoch seconds. */
export interface HistoryState {
  s: string;
  lu: number;
}

/** A stubbed answer to the recorder's history call: states per entity, or
 * "fail" for a recorder that can't be read. */
export type HistoryReply = Record<string, HistoryState[]> | "fail";

/** A sensor's history as Home Assistant answers it: `[minutes ago, value]`
 * pairs before `now`, null for unavailable. */
export function historyOf(now: number, readings: [number, number | null][]): HistoryState[] {
  return readings.map(([ago, v]) => ({
    s: v === null ? "unavailable" : String(v),
    lu: (now - ago * 60_000) / 1000,
  }));
}

export interface MountOptions {
  /** What the recorder's history call answers; empty history by default. */
  history?: HistoryReply;
}

/** Loads the bundle, creates the card, calls `setConfig` and gives it `hass`.
 * The history call answers with `options.history` (empty by default) and is
 * recorded for `historyCalls`. A stand-in for Home Assistant's dialog manager
 * opens the dialogs the card asks for with `show-dialog`, as Home Assistant
 * does: it creates the dialog element once, gives it `hass` and calls
 * `showDialog`. */
export async function mountCard(
  page: Page,
  config: Record<string, unknown>,
  hass: HassData,
  options: MountOptions = {},
) {
  await page.goto("about:blank");
  await loadBundle(page);
  await page.evaluate(
    ({ config, hass, history }) => {
      const w = window as any;
      w.__historyCalls = [];
      const callWS = async (msg: Record<string, unknown>) => {
        if (msg.type !== "history/history_during_period") return {};
        w.__historyCalls.push(msg);
        if (history === "fail") throw new Error("Unknown command.");
        return history ?? {};
      };
      w.__callWS = callWS;
      const dialogs: Record<string, any> = {};
      document.addEventListener("show-dialog", async (e) => {
        const { dialogTag, dialogImport, dialogParams } = (e as CustomEvent).detail;
        if (!dialogs[dialogTag]) {
          await dialogImport();
          dialogs[dialogTag] = document.createElement(dialogTag);
          document.body.append(dialogs[dialogTag]);
        }
        const dialog = dialogs[dialogTag];
        dialog.hass = (document.querySelector("mei-humidity-control-card") as any).hass;
        await dialog.showDialog(dialogParams);
      });
      w.__dialogs = dialogs;
      w.__dialogsClosed = [];
      document.addEventListener("dialog-closed", (e) =>
        w.__dialogsClosed.push((e as CustomEvent).detail.dialog),
      );
      const card = document.createElement("mei-humidity-control-card") as any;
      card.setConfig(config);
      card.hass = { ...hass, callService: async () => undefined, callWS };
      document.body.append(card);
    },
    { config, hass, history: options.history },
  );
  return page.locator("mei-humidity-control-card");
}

/** The history calls the card has made, as sent. */
export async function historyCalls(page: Page): Promise<Record<string, unknown>[]> {
  return page.evaluate(() => (window as any).__historyCalls);
}

/** A new live reading: sets `entityId`'s state, updated now, and gives the new
 * `hass` to the card and any dialog open from it, as Home Assistant does. */
export async function liveReading(page: Page, entityId: string, value: string) {
  await page.evaluate(
    ({ entityId, value }) => {
      const card = document.querySelector("mei-humidity-control-card") as any;
      const now = new Date().toISOString();
      const old = card.hass.states[entityId];
      const hass = {
        ...card.hass,
        states: {
          ...card.hass.states,
          [entityId]: { ...old, state: value, last_changed: now, last_updated: now },
        },
      };
      card.hass = hass;
      for (const dialog of Object.values((window as any).__dialogs)) (dialog as any).hass = hass;
    },
    { entityId, value },
  );
}

/** Loads the bundle with a stand-in `ha-form` that keeps the schema, data and
 * label function it is given, then creates the card's editor with `config`.
 * Returns the stand-in form. */
export async function mountEditor(page: Page, config: Record<string, unknown>, hass: HassData) {
  await page.goto("about:blank");
  await page.evaluate(() => {
    customElements.define("ha-form", class extends HTMLElement {});
  });
  await loadBundle(page);
  await page.evaluate(
    ({ config, hass }) => {
      const editor = document.createElement("mei-humidity-control-card-editor") as any;
      editor.hass = { ...hass, callService: async () => undefined, callWS: async () => ({}) };
      editor.setConfig(config);
      document.body.append(editor);
    },
    { config, hass },
  );
  const form = page.locator("mei-humidity-control-card-editor ha-form");
  await form.waitFor({ state: "attached" });
  return form;
}

/** The height Home Assistant's sections view gives a card `rows` rows tall: 56px
 * a row and 8px between rows. */
export function cellHeight(rows: number) {
  return rows * 64 - 8;
}

/** Loads the bundle in a standards-mode page (in quirks mode, percentage heights
 * resolve against any ancestor with a height, and hide the card not filling its
 * cell) and mounts the card the way HA's sections view does: in a cell of fixed
 * height holding the unstyled, inline `hui-card`, which holds a `height: 100%`
 * skeleton overlay, which holds the card. `ha-card` is a stand-in with HA's
 * block display and 1px border. Returns the card. */
export async function mountCardInGridCell(
  page: Page,
  config: Record<string, unknown>,
  hass: HassData,
  rows: number,
  width = 300,
) {
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.evaluate(() => {
    customElements.define(
      "ha-card",
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" }).innerHTML =
            "<style>:host{display:block;box-sizing:border-box;border:1px solid}</style><slot></slot>";
        }
      },
    );
  });
  await loadBundle(page);
  await page.evaluate(
    ({ config, hass, height, width }) => {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.style.cssText = `height:${height}px;width:${width}px`;
      const huiCard = document.createElement("hui-card");
      const overlay = document.createElement("ha-skeleton-overlay");
      overlay.style.height = "100%";
      const card = document.createElement("mei-humidity-control-card") as any;
      card.setConfig(config);
      card.hass = { ...hass, callService: async () => undefined, callWS: async () => ({}) };
      overlay.append(card);
      huiCard.append(overlay);
      cell.append(huiCard);
      document.body.append(cell);
    },
    { config, hass, height: cellHeight(rows), width },
  );
  return page.locator("mei-humidity-control-card");
}

/** What the card has sent since `recordSent`: Home Assistant's card action and
 * more-info events, and service calls, in order. */
export type Sent =
  | { event: "hass-action"; detail: { config: Record<string, unknown>; action: string } }
  | { event: "hass-more-info"; detail: { entityId: string } }
  | { service: string; data: Record<string, unknown> };

/** Starts recording the events the card fires up to Home Assistant and the
 * services it calls. Call after mounting. */
export async function recordSent(page: Page) {
  await page.evaluate(() => {
    const sent: unknown[] = [];
    (window as any).__sent = sent;
    for (const event of ["hass-action", "hass-more-info"]) {
      document.addEventListener(event, (e) =>
        sent.push({ event, detail: JSON.parse(JSON.stringify((e as CustomEvent).detail)) }),
      );
    }
    const card = document.querySelector("mei-humidity-control-card") as any;
    card.hass = {
      ...card.hass,
      callService: async (domain: string, service: string, data: Record<string, unknown>) => {
        sent.push({ service: `${domain}.${service}`, data });
      },
    };
  });
}

export async function sent(page: Page): Promise<Sent[]> {
  return page.evaluate(() => (window as any).__sent);
}

/** Presses and holds the card for longer than a hold. */
export async function hold(page: Page, target: import("@playwright/test").Locator) {
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
}

/** Back on a phone: Home Assistant's dialog manager calls `closeDialog()` on
 * the open dialogs. */
export async function pressBack(page: Page) {
  await page.evaluate(() => {
    for (const dialog of Object.values((window as any).__dialogs)) (dialog as any).closeDialog();
  });
}

/** The dialogs that have told Home Assistant's dialog manager they closed
 * (`dialog-closed`), by tag. */
export async function dialogsClosed(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as any).__dialogsClosed);
}

/** The history popup's dialog. */
export function historyPopup(page: Page) {
  return page.locator("mei-humidity-control-history").getByRole("dialog");
}

/** The parts of the screen the phone's system bars cover, in pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Sets the safe-area insets on the page, as Home Assistant's frontend does. */
export async function setSafeAreaInsets(page: Page, insets: Insets) {
  await page.evaluate((insets) => {
    for (const [side, size] of Object.entries(insets)) {
      document.documentElement.style.setProperty(`--safe-area-inset-${side}`, `${size}px`);
    }
  }, insets);
}
