// custom:mei-humidity-control-card: one card per Humidity control helper,
// configured with the helper's device and a layout. It finds the helper's
// entities itself from the device.

import { LitElement, css, html, nothing, type PropertyValues } from "lit";

import { controlsFor, manualRunTimeEntity, type Control } from "./controls";
import "./editor";
import { gaugeStyles } from "./gauge";
import type { HomeAssistant } from "./hass";
import { DEFAULT_LAYOUT, LAYOUTS } from "./layouts";
import { lineStyles } from "./line";
import { CARD_TYPE, cardNames, findEntity, firstDevice, readStatus } from "./status";
import { statusColors } from "./styles";

export interface CardConfig {
  type: string;
  device?: string;
  layout?: string;
  /** The card's title; empty or unset means the device's name. */
  name?: string;
  /** What the card calls the reference; empty or unset means the reference
   * sensor's name. */
  reference_name?: string;
}

const TICK_MS = 30 * 1000;

class MeiHumidityControlCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: CardConfig;
  private _timer?: number;

  static getConfigElement() {
    return document.createElement(`${CARD_TYPE}-editor`);
  }

  static getStubConfig(hass: HomeAssistant): CardConfig {
    return { type: `custom:${CARD_TYPE}`, device: firstDevice(hass), layout: DEFAULT_LAYOUT };
  }

  setConfig(config: CardConfig) {
    if (!config) throw new Error("Invalid configuration");
    if (config.layout && !(config.layout in LAYOUTS)) {
      throw new Error(`Unknown layout: ${config.layout}`);
    }
    this._config = config;
  }

  private get _layout() {
    return LAYOUTS[this._config?.layout ?? DEFAULT_LAYOUT];
  }

  getCardSize() {
    return this._layout.rows;
  }

  getGridOptions() {
    const rows = this._layout.rows;
    return { columns: 6, rows, min_columns: 4, min_rows: rows };
  }

  connectedCallback() {
    super.connectedCallback();
    // Times in the text ("18 min") and staleness move on without a state change.
    this._timer = window.setInterval(() => this.requestUpdate(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
  }

  private get _statusEntity() {
    return this.hass ? findEntity(this.hass, this._config?.device, "status") : undefined;
  }

  protected shouldUpdate(changed: PropertyValues) {
    if (!changed.has("hass") || changed.size > 1) return true;
    const old = changed.get("hass") as HomeAssistant | undefined;
    const id = this._statusEntity;
    const device = this._config?.device;
    return (
      !old ||
      !id ||
      old.states[id] !== this.hass!.states[id] ||
      // The Run button's label follows the manual run time.
      this._manualRunTimeChanged(old) ||
      (device !== undefined && old.devices?.[device] !== this.hass!.devices?.[device])
    );
  }

  protected render() {
    if (!this._config || !this.hass) return nothing;
    const id = this._statusEntity;
    if (!id) {
      this.removeAttribute("status");
      return html`<ha-card><div class="hint">
        Choose a Humidity control device in the card's settings.
      </div></ha-card>`;
    }
    const view = readStatus(this.hass.states[id], Date.now());
    this.setAttribute("status", view.value);
    this.toggleAttribute("greyed", view.greyed);
    const device = this._config.device!;
    const names = cardNames(
      this.hass,
      { device, name: this._config.name, reference_name: this._config.reference_name },
      view,
    );
    const ctx = {
      hass: this.hass,
      controls: controlsFor(view, this.hass, device),
      call: (control: Control) => this._call(control),
    };
    return html`
      <ha-card @click=${() => this._moreInfo(id)} tabindex="0">
        ${this._layout.render(names, view, ctx)}
      </ha-card>
    `;
  }

  private _manualRunTimeChanged(old: HomeAssistant): boolean {
    const id = manualRunTimeEntity(this.hass!, this._config?.device);
    return id !== undefined && old.states[id] !== this.hass!.states[id];
  }

  private _call(control: Control) {
    this.hass?.callService(control.domain, control.service, { entity_id: control.entityId });
  }

  private _moreInfo(entityId: string) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  static styles = [
    statusColors,
    lineStyles,
    gaugeStyles,
    css`
      :host {
        display: block;
      }
      ha-card {
        cursor: pointer;
        height: 100%;
        box-sizing: border-box;
      }
      .hint {
        padding: 16px;
        color: var(--secondary-text-color);
        font-size: 14px;
      }
    `,
  ];
}

if (!customElements.get(CARD_TYPE)) {
  customElements.define(CARD_TYPE, MeiHumidityControlCard);
}

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean }[];
  }
}

window.customCards = window.customCards ?? [];
if (!window.customCards.some((c) => c.type === CARD_TYPE)) {
  window.customCards.push({
    type: CARD_TYPE,
    name: "Humidity control",
    description: "What a meiHumidityControl helper is doing with the bathroom fan, and why.",
    preview: true,
  });
}
