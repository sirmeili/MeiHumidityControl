# meiHumidityControl

A Home Assistant helper integration that runs a bathroom vent fan from its humidity sensor. It turns the fan on when a shower starts, keeps it running until the room is actually dry, and tells you when a room isn't clearing.

> **Status: in design.** Nothing is installable yet. The full spec is [issue #1](https://github.com/sirmeili/meiHumidityControl/issues/1).

It replaces the [Bathroom humidity vent fan blueprint](https://github.com/sirmeili/meiBlueprints/blob/main/blueprints/automation/bathroom_humidity_fan.yaml) in [meiBlueprints](https://github.com/sirmeili/meiBlueprints). The blueprint works, but it has grown into a state machine written in Jinja templates that loses its place on every reload and needs two extra helpers per bathroom.

## What it does

- **Detects showers** by how fast humidity rises, with a hard limit as a backup, instead of a fixed percentage.
- **Compares the bathroom to a nearby room** (optional), so it knows what "dry" means today, even on a humid day.
- **Stays on until the room is clear:** back near the reference room, or well down from the shower's peak and no longer falling. A shower that holds the room at a steady 85% doesn't switch it off.
- **Handles back-to-back showers,** manual runs from the wall switch, and turning the fan off by hand.
- **Can pause the comparison** while something like a window fan is running.
- **Alerts only for showers that aren't clearing,** counted from when the shower ends, with an overall time limit.
- **Survives restarts and reloads** without cutting a run short.
- **Ships a dashboard card** with three layouts (status line, gauge, last-hour graph).

## How it's set up

One helper per bathroom, under **Settings → Helpers → Create helper → Humidity control**:

- **The setup form** picks the entities: humidity sensor, fan (a `fan` or `switch`), and optionally a reference humidity sensor, pause entities and alert notification targets. Change them later with **Configure**.
- **Tuning values** (fast-rise rate, hard limit, stop margins, alert time, manual run time and so on) are number entities on the helper's device. Change them any time, from the device page, a dashboard or an automation. Changes apply without cancelling a run.
- **Automatic control** is a switch. Off means shadow mode: the helper works out what it would do but never touches the fan.

No YAML, and no Derivative or Timer helpers: the integration works out the humidity rate and runs its own manual timer.

## Entities per bathroom

| Entity | Purpose |
| --- | --- |
| `sensor.<name>_humidity_control_status` | `idle`, `manual`, `shower`, `humid`, `not_clearing`, with the run's details as attributes |
| `sensor.<name>_humidity_rate` | the integration's humidity rate, %/min (diagnostic) |
| `switch.<name>_automatic_control` | on = controls the fan; off = shadow mode |
| `button.<name>_run_fan`, `_extend_run`, `_stop_fan` | manual run, +15 min, stop |
| number entities | one per tuning value |

## Installation (once released)

Through [HACS](https://hacs.xyz/) as a custom repository, category **Integration**:

1. HACS → ⋮ → **Custom repositories** → add `https://github.com/sirmeili/meiHumidityControl`, category Integration.
2. Install **meiHumidityControl** and restart Home Assistant.
3. Add a helper per bathroom as above. The dashboard card is registered automatically.

## Development

Built with Claude Code using [Matt Pocock's agent skills](https://github.com/mattpocock/skills), starting from the spec in [issue #1](https://github.com/sirmeili/meiHumidityControl/issues/1).

- **Reference material** for the port is in [`docs/reference/`](docs/reference/): the blueprint being replaced, its documentation, a script that replays recorded history through it, and the dashboard card mockups.
- **Design rules:** the decision logic lives in one pure-Python module with no Home Assistant imports, so it can be tested by replaying recorded showers. Every recorded shower must come out at least as well as it did under the blueprint.
- **Targets** Home Assistant 2026.12.
