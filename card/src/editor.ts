// The card's visual editor: the helper's device, the card's name, the
// reference's name, the layout, and what tap, hold and double tap do.

import { LitElement, html, nothing } from "lit";

import {
  DEFAULT_ACTIONS,
  GESTURES,
  HISTORY_ACTION,
  actionFor,
  actionKey,
  type ActionConfig,
  type ActionSettings,
  type Gesture,
} from "./actions";
import type { HomeAssistant } from "./hass";
import { DEFAULT_LAYOUT, LAYOUTS } from "./layouts";
import type { CardNameSettings } from "./names";
import { CARD_TYPE, DOMAIN } from "./status";

interface EditorConfig extends CardNameSettings, ActionSettings {
  type: string;
  layout?: string;
}

const LABELS: Record<string, string> = {
  device: "Humidity control device",
  name: "Name",
  reference_name: "Reference name",
  layout: "Layout",
  tap_action_type: "Tap",
  tap_action: "Tap action",
  hold_action_type: "Hold",
  hold_action: "Hold action",
  double_tap_action_type: "Double tap",
  double_tap_action: "Double tap action",
};

// Home Assistant's action picker can't offer the card's own History action, so
// each gesture gets a choice of History or a Home Assistant action, and the
// picker only for the latter.
const HOME_ASSISTANT = "home_assistant";
const typeKey = (gesture: Gesture) => `${gesture}_action_type`;

const isHistory = (action: ActionConfig) => action.action === HISTORY_ACTION;

/** The Home Assistant action a gesture takes when switched from History, or
 * when its picker is set back to default: its default, or more-info where that
 * is History. */
function homeAssistantDefault(gesture: Gesture): ActionConfig {
  const action = DEFAULT_ACTIONS[gesture];
  return isHistory(action) ? { action: "more-info" } : action;
}

function actionFields(config: EditorConfig) {
  return GESTURES.flatMap((gesture) => [
    {
      name: typeKey(gesture),
      required: true,
      selector: {
        select: {
          mode: "dropdown",
          options: [
            { value: HISTORY_ACTION, label: "History" },
            { value: HOME_ASSISTANT, label: "Home Assistant action" },
          ],
        },
      },
    },
    ...(isHistory(actionFor(config, gesture))
      ? []
      : [
          {
            name: actionKey(gesture),
            selector: { ui_action: { default_action: homeAssistantDefault(gesture).action } },
          },
        ]),
  ]);
}

/** The form's data for the gestures: each one's type, and its action if that
 * is a Home Assistant one. */
function actionData(config: EditorConfig): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const gesture of GESTURES) {
    const action = actionFor(config, gesture);
    data[typeKey(gesture)] = isHistory(action) ? HISTORY_ACTION : HOME_ASSISTANT;
    if (!isHistory(action)) data[actionKey(gesture)] = action;
  }
  return data;
}

/** The card config for the form's `value`: each gesture's action from its type
 * and picker, left out when it is the gesture's default. */
function configFrom(value: Record<string, unknown>): EditorConfig {
  const config = { ...value } as Record<string, unknown>;
  for (const gesture of GESTURES) {
    const type = config[typeKey(gesture)];
    delete config[typeKey(gesture)];
    const picked = config[actionKey(gesture)] as ActionConfig | undefined;
    const action =
      type === HISTORY_ACTION
        ? { action: HISTORY_ACTION }
        : picked && !isHistory(picked)
          ? picked
          : homeAssistantDefault(gesture);
    if (sameAction(action, DEFAULT_ACTIONS[gesture])) delete config[actionKey(gesture)];
    else config[actionKey(gesture)] = action;
  }
  return config as unknown as EditorConfig;
}

const sameAction = (a: ActionConfig, b: ActionConfig) => JSON.stringify(a) === JSON.stringify(b);

const schema = (config: EditorConfig) => [
  { name: "device", required: true, selector: { device: { integration: DOMAIN } } },
  // Optional; left empty, the card uses the device's name.
  { name: "name", selector: { text: {} } },
  // Optional; left empty, the card uses the reference sensor's name.
  { name: "reference_name", selector: { text: {} } },
  {
    name: "layout",
    required: true,
    selector: {
      select: {
        mode: "dropdown",
        options: Object.entries(LAYOUTS).map(([value, { label }]) => ({ value, label })),
      },
    },
  },
  ...actionFields(config),
];

/** ha-form is loaded lazily by the frontend; loading an entities card's editor
 * defines it. */
async function loadHaForm() {
  if (customElements.get("ha-form")) return;
  const helpers = await (window as any).loadCardHelpers?.();
  const card = await helpers?.createCardElement({ type: "entities", entities: [] });
  await card?.constructor?.getConfigElement?.();
}

class MeiHumidityControlCardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: EditorConfig;

  connectedCallback() {
    super.connectedCallback();
    loadHaForm().then(() => this.requestUpdate());
  }

  setConfig(config: EditorConfig) {
    this._config = config;
  }

  protected render() {
    if (!this.hass || !this._config) return nothing;
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${{ layout: DEFAULT_LAYOUT, ...this._config, ...actionData(this._config) }}
        .schema=${schema(this._config)}
        .computeLabel=${(s: { name: string }) => LABELS[s.name] ?? s.name}
        @value-changed=${this._changed}
      ></ha-form>
    `;
  }

  private _changed(ev: CustomEvent) {
    ev.stopPropagation();
    const config = configFrom({ ...this._config, ...ev.detail.value });
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }),
    );
  }
}

if (!customElements.get(`${CARD_TYPE}-editor`)) {
  customElements.define(`${CARD_TYPE}-editor`, MeiHumidityControlCardEditor);
}
