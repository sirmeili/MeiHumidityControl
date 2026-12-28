// The parts of Home Assistant's frontend `hass` object the card uses.

export interface HassEntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

export interface HassEntityEntry {
  entity_id: string;
  device_id?: string | null;
  platform?: string;
  translation_key?: string | null;
}

export interface HassDeviceEntry {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntityState>;
  entities: Record<string, HassEntityEntry>;
  devices: Record<string, HassDeviceEntry>;
  themes?: { darkMode?: boolean };
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
  language?: string;
  callWS<T>(message: { type: string; [key: string]: unknown }): Promise<T>;
}

/** One state in a `history/history_during_period` answer (compressed form:
 * `s` the state, `lu` / `lc` last updated / changed in epoch seconds). */
export interface HassHistoryState {
  s: string;
  lu?: number;
  lc?: number;
}
