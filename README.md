![meiHumidityControl](docs/design/readme-logo.png)

A Home Assistant helper that runs a bathroom vent fan from the bathroom's humidity sensor. It turns the fan on when a shower starts and keeps it running until the room is actually dry. If a room isn't clearing, it tells you.

It replaces the [Bathroom humidity vent fan blueprint](https://github.com/sirmeili/meiBlueprints/blob/main/blueprints/automation/bathroom_humidity_fan.yaml) from [meiBlueprints](https://github.com/sirmeili/meiBlueprints). You need no YAML, no Derivative helper and no Timer helper.

## What it does

- **Detects showers** by how fast humidity rises, with a hard limit as a backup, instead of a fixed percentage.
- **Compares the bathroom to a nearby room** (optional), so it knows what "dry" means today, even on a humid day.
- **Stays on until the room is clear.** That means back near the reference room, or well down from the shower's peak and no longer falling. A shower that holds the room at a steady 85% doesn't switch it off.
- **Handles back-to-back showers.** It also handles manual runs from the wall switch and you turning the fan off by hand.
- **Can ignore the comparison** while something like a window fan or an open window is on.
- **Alerts only for showers that aren't clearing.** The alert clock starts when the shower ends, and there is an overall time limit.
- **Survives restarts and reloads** without cutting a run short.
- **Ships a dashboard card** with three layouts: a status line, a gauge and a last-hour graph.

## Requirements

- Home Assistant 2026.12 or newer.
- [HACS](https://hacs.xyz/).
- For each bathroom: a humidity sensor and a vent fan, as a `fan` or a `switch` entity.
- Optional: a humidity sensor in a nearby room that showers don't affect, such as a bedroom or hallway. This is the **reference**.

## Install

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=sirmeili&repository=MeiHumidityControl&category=integration)

1. Click the button above. It opens HACS in your Home Assistant and offers to add this repository as a custom repository, category **Integration**.

   Or add it by hand: **HACS → ⋮ → Custom repositories**, repository `https://github.com/sirmeili/MeiHumidityControl`, type **Integration**.
2. Select **Download** to install **meiHumidityControl**.
3. Restart Home Assistant.

HACS offers new releases as updates.

## Set up a bathroom

Add one helper per bathroom.

[![Open your Home Assistant instance and start setting up a new Humidity control helper.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=meihumiditycontrol)

1. Go to **Settings → Devices & services → Helpers → Create helper → Humidity control**, or click the button above.
2. Fill in the form:
   - **Name:** the bathroom, such as `Master Bath`. The device and its entities are named after it, and you can't change the name later.
   - **Humidity sensor:** the bathroom's humidity sensor.
   - **Fan:** the vent fan. It can be a `fan` or a `switch`. A fan can only belong to one helper.
   - **Reference sensor** (optional): a nearby room's humidity sensor. It must be a different sensor from the humidity sensor. Without a reference, the helper still runs on fast rise, the hard limit and the drop from the peak.
   - **Pause entities** (optional): switches, fans, binary sensors or input booleans, such as a window fan or window sensors. While any of them is on, the reference is ignored.
   - **Alert targets** (optional): notify entities and mobile app devices that get the not-clearing alert. Only mobile app targets get the **Turn off** and **Keep going** buttons. Other targets get the text only.
3. Select **Submit**.

The helper starts managing the fan straight away with the default tuning below. To change anything except the name later, use [Configure](#change-the-settings).

### Change the settings

1. Open the bathroom's device page, for example with **Settings → Devices & services → Devices → Master Bath**.
2. Under **Device info**, select **meiHumidityControl**.
3. Select **Configure** next to the bathroom.
4. Pick what to change:
   - **Sensors and fan:** the setup form, without the name.
   - **Tuning:** when the fan starts and stops (see [Tuning](#tuning)).

Each one leaves the other's settings alone, and saving doesn't end a run in progress.

### Entities

Each helper creates one device. For a helper named `Master Bath`:

| Entity | What it is |
| --- | --- |
| `sensor.master_bath_status` | What the helper is doing (see [Status](#status)), with the run's details as attributes |
| `sensor.master_bath_humidity_rate` | The helper's own humidity rate, in %/min (diagnostic) |
| `switch.master_bath_automatic_control` | On: the helper manages the fan. Off: hands off |
| `button.master_bath_run` | Starts a manual run for the manual run time |
| `button.master_bath_extend` | Adds 15 minutes to the current run. Presses stack, and it does nothing while idle |
| `button.master_bath_stop` | Ends the run and turns the fan off |
| `number.master_bath_manual_run_time` | How long a manual run lasts (see [Tuning](#tuning)) |

While Automatic control is off, Run and Extend are unavailable. Stop still works.

### Add the card

The card is installed and registered with the integration. You don't add a dashboard resource yourself.

1. Edit a dashboard and select **Add card**.
2. Pick **Humidity control**.
3. Choose the helper's device and a layout:
   - **line:** one status line.
   - **gauge:** a large humidity reading with the controls: Stop and +15 min while running, Run while idle, Resume (and Turn off, if the fan is on) while hands off.
   - **graph:** the last 60 minutes of bathroom and reference humidity, with the current run shaded and the stop line drawn when there is a `stop_target`.

In YAML, the card is:

```yaml
type: custom:mei-humidity-control-card
device: <the helper's device id>
layout: gauge   # line, gauge or graph
```

The card greys out when the humidity sensor is unavailable, and when its data is more than 10 minutes old during a run.

#### Tap, hold and double tap

Set what they do in the card's editor, or with `tap_action`, `hold_action` and `double_tap_action`, as on Home Assistant's own cards. Each takes Home Assistant's standard actions (`more-info`, `toggle`, `navigate`, `url`, `perform-action`, `assist`, `none`) or `history`, which opens the history popup: the last 24 hours of bathroom and reference humidity, with each run in that time shaded in its status colour and listed underneath with its length, peak and why it ended (hover a row for the full decision). The running run's stop line is drawn too, when it has a `stop_target`. Hover the graph to read the values at any time. `more-info` opens the Status sensor's details.

| Gesture | Default |
| --- | --- |
| Tap | `history` |
| Hold | `more-info` |
| Double tap | `none` |

```yaml
tap_action:
  action: more-info   # the tap of earlier versions: the Status sensor's details
```

The Gauge layout's buttons only do their own thing.

## Tuning

Change the tuning under [Configure](#change-the-settings) → **Tuning**. The form has the three groups below, and each field says what it does and its default. A change applies at the next evaluation. Saving doesn't end or restart a run in progress, but the new values decide when it ends. The defaults were tuned on real showers, so a new bathroom should work well without changes.

> [!WARNING]
> Up to version 0.4.0, every tuning value was a number entity (`number.<name>_…`). Only the manual run time still is, so automations, scripts and dashboards can no longer read or change the others. Upgrading keeps your saved values and removes the other entities.

Percentages are relative humidity points.

**When the fan starts**

| Setting | Default | What it does |
| --- | --- | --- |
| Fast-rise rate | 0.8 %/min | Humidity rising faster than this for 1 minute starts a shower run. |
| Hard limit | 80% | Humidity above this for 2 minutes starts a shower run, reference or not. |
| Above reference to start | 10% | The bathroom this far above the reference for 2 minutes, while rising at least the reference rise rate, starts a humid run. |
| Reference rise rate | 0.3 %/min | How fast the bathroom must be rising for "above reference to start" to count. Stops a bathroom that is simply humid all day from starting the fan. |
| Rise to shower | 5% | A humid run becomes a shower run once its peak climbs this far above its start humidity. A manual run becomes one once humidity is this far above the lowest seen during it. |

**When the fan stops**

| Setting | Default | What it does |
| --- | --- | --- |
| Above reference to stop | 5% | A run can end once the bathroom is within this of the reference and no longer rising. |
| Drop from peak | 5% | How far below the peak the room must fall before it can count as settled. |
| Settled rate | 0.15 %/min | Settled means humidity falls no faster than this (and isn't rising)… |
| Settled for | 3 min | …for this long. A settled room ends the run, even on a humid day. |
| Minimum run time | 10 min | No run ends by itself sooner than this, so the fan doesn't flicker. Stop, turning the fan off, hands off and the overall cap still end it at once. |

**Time limits and alerts**

| Setting | Default | What it does |
| --- | --- | --- |
| Alert after the shower | 45 min | A shower run still not clear this long after the shower ended alerts you. A run that isn't a shower run turns the fan off quietly this long after it started. |
| Extra run time after alert | 60 min | How long the fan keeps going after an alert before it turns off. |
| Never run longer than | 180 min | The overall cap: the fan never runs longer than this, counted from when it came on. A shower run that reaches it alerts you if no alert was sent yet. |
| Give up after (no shower) | 20 min | A run that isn't a shower run and has dropped less than "must drop by" after this long ends quietly. This is for open windows on a humid day. |
| Must drop by | 2% | See "give up after". |

**Manual run time**

How long a manual run lasts, 20 min by default. This one is a number entity on the device page instead of a form field, so you can also change it from a dashboard or an automation. At the first sign of a shower, a manual run becomes a shower run without waiting for this. If the room is humid when the time is up, the run becomes a humid or shower run instead of stopping.

A shower counts as ended once humidity is 2% below the peak. If humidity then climbs 2.5% or more above its lowest since, that's a second shower. The run carries on, judged by the new shower: its peak, the minimum run time and the alert clock start again, and a run that was not clearing goes back to `shower`. The overall cap still counts from when the fan came on. The 2% and 2.5% are fixed, not settings.

## Status

`sensor.<name>_status` has one of these values:

| Status | Meaning |
| --- | --- |
| `idle` | No run. The helper is watching the humidity and the fan is off. |
| `manual` | A person turned the fan on: the wall switch, a dashboard, voice or the Run button. It turns off after the manual run time, unless there is a sign of a shower before then (the run becomes `shower` at once) or the room is humid by then. |
| `shower` | A shower run: a fast rise, the hard limit, or a humid or manual run in which humidity climbed by the rise to shower. Only shower runs alert. |
| `humid` | The bathroom is above the reference and rising, with no sign of a shower yet. |
| `not_clearing` | A shower run that wasn't clear by "alert after the shower". The alert has been sent, and the fan is on its extra run time. |
| `hands_off` | Automatic control is off. The helper starts nothing, switches nothing and tracks nothing. |

A missing humidity sensor isn't a status value. While the sensor is gone, the status stays as it is and the `humidity_available` attribute is `false`. A run in progress keeps the fan on and, if the sensor doesn't come back, ends only on time: at the overall cap, when a manual run's time is up, or when the extra run time after an alert is over. The status itself is `unavailable` only if the helper has failed.

The **reference is paused** while any pause entity is on. That shows as the `reference_paused` and `reference_paused_by` attributes, and as a "comparison paused" note on the card. It isn't a status value. Fast rise and the hard limit still start the fan while the reference is paused.

Other attributes:

- `reason`: why the run started (`fast_rise`, `hard_limit`, `rise_to_shower`, `above_reference`, `manual` or `restart`). `rise_to_shower` is a shower noticed during a manual run.
- `started_at`, `fan_on_at`, `shower_ended_at`, `alert_due_at` and `ends_by`: the run's times.
- `start_humidity`, `peak_humidity` (the latest shower's peak) and `reference_humidity`.
- `stop_target`: the humidity at which the room counts as back to the reference, which is the reference plus "above reference to stop". A run can also end above it, once humidity has settled. It is empty when there is no run, during a manual run, and while there is no usable reference (none configured, unavailable or paused).
- `alert_sent`, `not_clearing_at` (when the run went not clearing) and `shower_run`.
- `last_decision`: one sentence on why the fan did what it did, such as "Off: back within 5% of the bedroom".
- `run_log`: the runs and hands-off stretches that ended in the last 24 hours, oldest first, for the history popup. Each run has its `kind` (`shower`, `humid` or `manual`), `start`, `end`, `peak` (the highest humidity of the whole run), `end_reason` (`settled`, `back_to_reference`, `not_helping`, `not_clear_in_time`, `time_up`, `extra_time_up`, `overall_cap`, `stopped`, `turned_off_by_hand`, `hands_off`, `became_humid` or `became_shower`), the `decision` that ended it and `not_clearing_at` (set only if the run was not clearing when it ended). A hands-off stretch has `kind` `hands_off` and only a `start` and `end`; while still hands off its `end` is empty. It survives restarts and isn't recorded in Home Assistant's history.

Status changes appear in the logbook.

## Alerts

The helper alerts when a shower run is **not clearing**, and when one reaches the overall cap with no alert sent yet. The message gives the humidity and the time since the shower ended:

> Master Bath fan: still 74% 45 min after the shower. Fan stays on up to 60 min more.

On a phone with the Home Assistant app, the alert has two buttons:

- **Turn off:** the same as the Stop button.
- **Keep going:** the same as the Extend button (+15 min).

A button tapped after its run has ended does nothing.

### The `meihumiditycontrol_alert` event

Every alert also fires a `meihumiditycontrol_alert` event, whether or not you set any alert targets. Use it to react in your own automations, for example to flash a light or announce on a speaker.

| Field | Contents |
| --- | --- |
| `entry_id` | The helper's config entry |
| `name` | The helper's name, such as `Master Bath` |
| `message` | The alert text |
| `humidity` | The bathroom humidity, or `null` if unknown |
| `minutes_since_shower_ended` | Minutes since the shower ended, or `null` if it never ended |
| `minutes_more` | How long the fan stays on now. `0` means it was turned off at the overall cap |
| `run_id` | The run the alert is about |
| `turn_off_action`, `keep_going_action` | The phone action ids for this run's buttons |

```yaml
triggers:
  - trigger: event
    event_type: meihumiditycontrol_alert
    event_data:
      name: Master Bath
actions:
  - action: tts.speak
    target:
      entity_id: tts.home_assistant_cloud
    data:
      media_player_entity_id: media_player.kitchen
      message: "{{ trigger.event.data.message }}"
```

## Automatic control and manual use

- **Turning the fan on yourself** starts a manual run. The helper's own turn-on never counts as one.
- **Turning the fan off yourself** ends any run, with no alert.
- **Automatic control off** (hands off) leaves the fan as it is and stops the helper from doing anything. Turn it off for guests, a repair or a quiet evening.
- **Automatic control back on** starts a manual run if the fan is on, and goes idle if it is off.

## Development

- **Decision logic** lives in `custom_components/meihumiditycontrol/core/`: pure Python with no Home Assistant imports, tested by replaying recorded showers (`tests/`).
- **The Home Assistant layer** is tested in a Home Assistant test instance (`tests/ha/`).
- **The card** is TypeScript and Lit in `card/`. It is built into `custom_components/meihumiditycontrol/frontend/`, and the built file is committed. Rebuild it with `npm ci && npm run build` in `card/` after any change.
- **The icon and logo** Home Assistant shows are PNGs in `custom_components/meihumiditycontrol/brand/`, exported from the SVG sources in [`docs/design/`](docs/design/) and committed, along with the README's logo. Re-export them with `npm run brand` in `card/` after changing a source.
- **CI** runs the Python tests, hassfest, HACS validation, the card build and the brand export on every push and pull request.
- **Domain terms** are defined in [`GLOSSARY.md`](GLOSSARY.md). Reference material from the blueprint is in [`docs/reference/`](docs/reference/).

### Releasing

1. Set `version` in `custom_components/meihumiditycontrol/manifest.json` to the new version, for example `0.2.0`, and merge to `main`.
2. Tag that commit `v0.2.0` and push the tag.

The release workflow runs the checks, confirms that the manifest version matches the tag, and creates the GitHub release that HACS offers as an update.
