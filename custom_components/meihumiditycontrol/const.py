"""Constants shared by the Home Assistant side of the integration."""

DOMAIN = "meihumiditycontrol"

CONF_NAME = "name"
CONF_HUMIDITY_SENSOR = "humidity_sensor"
CONF_FAN = "fan"

TICK_SECONDS = 30

# The alert targets: notify entity ids and notify.mobile_app_* service names.
CONF_ALERT_TARGETS = "alert_targets"

EVENT_ALERT = f"{DOMAIN}_alert"
# Fired by the mobile app when a notification button is tapped.
EVENT_MOBILE_APP_ACTION = "mobile_app_notification_action"
