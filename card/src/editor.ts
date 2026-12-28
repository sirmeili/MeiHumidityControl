// The card's visual editor: the helper's device, the card's name, the
// reference's name and the layout.

import { LitElement, html, nothing } from "lit";

import type { HomeAssistant } from "./hass";
import { DEFAULT_LAYOUT, LAYOUTS } from "./layouts";
import type { CardNameSettings } from "./names";
import { CARD_TYPE, DOMAIN } from "./status";

interface EditorConfig extends CardNameSettings {
  type: string;
  layout?: string;
}

const LABELS: Record<string, string> = {
  device: "Humidity control device",
  name: "Name",
  reference_name: "Reference name",
  layout: "Layout",
};

const schema = () => [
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
        .data=${{ layout: DEFAULT_LAYOUT, ...this._config }}
        .schema=${schema()}
        .computeLabel=${(s: { name: string }) => LABELS[s.name] ?? s.name}
        @value-changed=${this._changed}
      ></ha-form>
    `;
  }

  private _changed(ev: CustomEvent) {
    ev.stopPropagation();
    const config = { ...this._config, ...ev.detail.value };
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }),
    );
  }
}

if (!customElements.get(`${CARD_TYPE}-editor`)) {
  customElements.define(`${CARD_TYPE}-editor`, MeiHumidityControlCardEditor);
}
