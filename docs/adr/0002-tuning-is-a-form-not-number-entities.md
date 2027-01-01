# Tuning is a form, not number entities

The tuning values are changed in a form under Configure, in groups with help text. They are no longer number entities. This replaces user story 14 of the spec (#3), which asked for a number entity per value so that tuning could be changed live without reopening a form.

Home Assistant has nowhere to show help text for an entity, so 16 number entities per bathroom filled the device and Helpers pages with short names and no explanation. In practice they were rarely needed: in the maintainer's Home Assistant nothing used them, and every value was at its default. Changes still apply live, at the next evaluation, without ending a run.

## Considered options

- **Keep the number entities next to the form**: keeps the clutter, and gives every value two places to change it.
- **Keep the number entities, disabled by default**: existing helpers would keep theirs enabled, and an enabled one still has no explanation.

## Consequences

- Automations, scripts and dashboards can't read or change tuning. The one exception is the manual run time, a read-only attribute of the Status sensor, because the card's Run button shows it.
- Tuning stays in its own store, apart from the config entry's options, so values saved before the change carry over and saving tuning doesn't reload the helper.
- The old number entities are removed from the entity registry every time a helper starts. A number entity added later has to change that cleanup.
