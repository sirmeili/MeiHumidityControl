// The controls for the helper's current state (spec story 82): Stop and +15 min
// while running, Run (labelled with the manual run time) while idle, and Resume
// plus Turn off (if the fan is on) while hands off. Each presses one of the
// helper's own entities, found on its device by translation key.

import type { HomeAssistant } from "./hass";
import { findEntity, type StatusView } from "./status";

export interface Control {
  label: string;
  /** What it does, for the button's tooltip and screen readers. */
  title: string;
  domain: string;
  service: string;
  entityId: string;
}

/** What a layout gets besides the name and status: hass (e.g. for history), the
 * controls to show, and how to carry one out. */
export interface LayoutContext {
  hass: HomeAssistant;
  controls: Control[];
  call: (control: Control) => void;
}

/** The helper's Manual run time number entity, whose value labels the Run button. */
export function manualRunTimeEntity(
  hass: HomeAssistant,
  deviceId: string | undefined,
): string | undefined {
  return findEntity(hass, deviceId, "manual_run_time");
}

function manualRunTime(hass: HomeAssistant, deviceId: string): number | undefined {
  const id = manualRunTimeEntity(hass, deviceId);
  const value = id ? Number(hass.states[id]?.state) : NaN;
  return Number.isFinite(value) ? value : undefined;
}

export function controlsFor(
  view: StatusView,
  hass: HomeAssistant,
  deviceId: string,
): Control[] {
  const entity = (key: string) => findEntity(hass, deviceId, key);
  const press = (key: string, label: string, title: string): Control[] => {
    const entityId = entity(key);
    return entityId ? [{ label, title, domain: "button", service: "press", entityId }] : [];
  };

  if (view.running) {
    return [
      ...press("stop", "Stop", "End the run and turn the fan off"),
      ...press("extend", "+15 min", "Keep the fan running 15 minutes longer"),
    ];
  }
  if (view.value === "idle") {
    const minutes = manualRunTime(hass, deviceId);
    return press(
      "run",
      minutes === undefined ? "Run" : `Run ${minutes} min`,
      "Run the fan for the manual run time",
    );
  }
  if (view.value === "hands_off") {
    const automatic = entity("automatic_control");
    return [
      ...(automatic
        ? [{
            label: "Resume",
            title: "Turn Automatic control back on",
            domain: "switch",
            service: "turn_on",
            entityId: automatic,
          }]
        : []),
      ...(view.fanOn ? press("stop", "Turn off", "Turn the fan off") : []),
    ];
  }
  return [];
}
