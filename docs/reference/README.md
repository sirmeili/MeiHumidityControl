# Reference material

Files for building meiHumidityControl. They describe the behaviour it has to match; none of them ship with the integration.

| File | What it is |
| --- | --- |
| [`bathroom_humidity_fan.yaml`](bathroom_humidity_fan.yaml) | The Home Assistant automation blueprint being replaced, as of [meiBlueprints PR #9](https://github.com/sirmeili/meiBlueprints/pull/9) (alert counted from the end of the shower, 3-hour cap). Its rules are the behaviour to port. Live copy: [meiBlueprints](https://github.com/sirmeili/meiBlueprints/blob/main/blueprints/automation/bathroom_humidity_fan.yaml). |
| [`bathroom_humidity_fan.md`](bathroom_humidity_fan.md) | The blueprint's documentation: terms, what it does, helpers, tuning tips. |
| [`blueprint_replay.py`](blueprint_replay.py) | Replays recorded Home Assistant history through the blueprint's own templates every 30 seconds and prints what it would have done. Use it to compare the new engine with the blueprint on the same data. |
| [`card-mockups.png`](card-mockups.png), [`card-mockups.dc.html`](card-mockups.dc.html) | The dashboard card's three layouts (A status line, B gap gauge, C last hour) in its five states. The `.dc.html` is the design source with the sample values. |

## The master bath setup these came from

| Role | Entity |
| --- | --- |
| Bathroom humidity | `sensor.master_bathroom_environmental_sensor_humidity` (SONOFF SNZB-02P on Zigbee2MQTT; reports only on change) |
| Reference (bedroom) | `sensor.master_bedroom_environmental_sensor_humidity` (Zigbee, from Dec 22, 2026) |
| Fan | `fan.master_bathroom_vent_fan` (a switch shown as a fan) |
| Pause entity | `switch.whole_house_fan` (a 20" window fan pulling air through open windows) |
| Rate (blueprint only) | `sensor.master_bathroom_master_bathroom_environmental_sensor_master_bathroom_humidity_rate`, Derivative helper, 5 min window, 1 min max sub-interval |

The other two bathrooms: guest bath (`sensor.guest_bathroom_environmental_sensor_humidity`, `fan.guest_bathroom_vent_fan`) and front bath (`sensor.winnie_s_bathroom_environmental_sensor_humidity`, `switch.front_bathroom_vent_fan`).
