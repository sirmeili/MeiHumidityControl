// The history popup: the History action's dialog. It shows the last 24 hours
// of bathroom humidity and the reference, read once from Home Assistant's
// history when it opens and kept up to date with live readings, with the
// runs shaded on the graph and listed underneath.
//
// It is opened through Home Assistant's dialog manager (`show-dialog`), which
// gives it `hass`, keeps it updated, and closes it on Back. The dialog itself
// is a native modal `<dialog>`: Esc and the close button close it, and it
// fills the screen on a phone.

import { LitElement, css, html, nothing } from "lit";

import type { HomeAssistant } from "./hass";
import type { CardNameSettings } from "./names";

export const HISTORY_DIALOG = "mei-humidity-control-history";

/** What the card hands the popup: its Status sensor and the settings its names
 * come from. */
export interface HistoryParams {
  statusId: string;
  settings: CardNameSettings;
}

/** Opens the history popup for a card, through Home Assistant's dialog manager. */
export function openHistory(from: HTMLElement, params: HistoryParams) {
  from.dispatchEvent(
    new CustomEvent("show-dialog", {
      detail: {
        dialogTag: HISTORY_DIALOG,
        dialogImport: () => Promise.resolve(),
        dialogParams: params,
      },
      bubbles: true,
      composed: true,
    }),
  );
}

class MeiHumidityControlHistory extends LitElement {
  static properties = {
    hass: { attribute: false },
    _params: { state: true },
  };

  hass?: HomeAssistant;
  private _params?: HistoryParams;

  /** Called by Home Assistant's dialog manager. */
  async showDialog(params: HistoryParams) {
    this._params = params;
    await this.updateComplete;
    const dialog = this.renderRoot.querySelector("dialog");
    if (dialog && !dialog.open) dialog.showModal();
  }

  /** Called by Home Assistant's dialog manager, e.g. on Back. */
  closeDialog() {
    this.renderRoot.querySelector("dialog")?.close();
    return true;
  }

  private _closed() {
    this._params = undefined;
    this.dispatchEvent(
      new CustomEvent("dialog-closed", {
        detail: { dialog: HISTORY_DIALOG },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected render() {
    if (!this._params || !this.hass) return nothing;
    return html`<dialog @close=${this._closed}></dialog>`;
  }

  static styles = css``;
}

if (!customElements.get(HISTORY_DIALOG)) {
  customElements.define(HISTORY_DIALOG, MeiHumidityControlHistory);
}
