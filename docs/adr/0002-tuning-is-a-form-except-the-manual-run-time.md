# Tuning is a form, except the manual run time

The tuning values are changed in a form under Configure, in groups with help text. They are no longer number entities, except the manual run time. This replaces user story 14 of the spec (#3), which asked for a number entity per value so that tuning could be changed live without reopening a form.

Home Assistant has nowhere to show help text for an entity, so 16 number entities per bathroom filled the device and Helpers pages with short names and no explanation. In practice they were rarely needed: in the maintainer's Home Assistant nothing used them, and every value was at its default. Changes still apply live, at the next evaluation.

The manual run time is different. It is a choice a person may change from day to day or from an automation, not a rule for how the fan decides; its name explains itself; and the card's Run button shows it. It is only an entity, not also a form field, so there is one place to change it.

## Considered options

- **Keep every number entity next to the form**: keeps the clutter, and gives every value two places to change it.
- **Keep the number entities, disabled by default**: existing helpers would keep theirs enabled, and an enabled one still has no explanation.
- **Move the manual run time into the form too**: automations could no longer change it, and the card would need another way to read it.

## Consequences

- Automations, scripts and dashboards can read and change the manual run time, and no other tuning.
- All tuning stays in its own store, apart from the config entry's options, so values saved before the change carry over and saving tuning doesn't reload the helper.
- The old number entities of the form's values are removed from the entity registry every time a helper starts. The manual run time's entity keeps its unique id, so it carries over with its entity id and history.
