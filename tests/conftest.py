"""Skip the Home Assistant tests (tests/ha) when Home Assistant isn't installed,
so the decision core's tests run on their own."""

import importlib.util

collect_ignore = [] if importlib.util.find_spec("homeassistant") else ["ha"]
