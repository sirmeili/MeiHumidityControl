# AGENTS.md

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues on `sirmeili/MeiHumidityControl`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Pre-PR checks

Before opening a PR, run the `meiskills-agentic-engineering:test-integrity` and `meiskills-agentic-engineering:red-check` skills with `gate`. For each failure, fix the test, or report it to the user before the PR.

### meilabs.dev

This repo appears on meilabs.dev through `meilabs.yaml` and its GitHub milestones.

- When you file an issue that's part of a Milestone, assign it to that milestone. When work on a new Milestone starts, create its milestone (title: code, then name, like "M6 Window sensors"), and close it when it's finished.
- At the end of a session that changed something `meilabs.yaml` describes (status, links, tags, the Roadmap, the working rules or stats it lists), show the edit you'd make and ask whether to apply it. Don't change it without a yes.
