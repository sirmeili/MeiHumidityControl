# Changelog

What changes for you in each release. The GitHub releases list the pull requests.

## Unreleased

### Added

- **History popup.** Tapping the card opens the last 24 hours of bathroom humidity against the reference, with the running run shaded in its status colour and its stop line drawn. Hover the graph to read the humidity, the reference and the run at any time. It closes with Esc, its close button or Back, and fills the screen on a phone. If Home Assistant's history can't be read, it fills in from live readings.

### Changed

- **Tapping the card opens History.** Tap, hold and double tap are now set on the card, as on Home Assistant's own cards, with `tap_action`, `hold_action` and `double_tap_action` or in the card's editor. Each takes Home Assistant's standard actions or `history`. The defaults are tap: History, hold: the Status sensor's details, double tap: nothing. Cards set up before this release have no `tap_action`, so their tap changes from the Status sensor's details to History. To get the old tap back, add this to the card:

  ```yaml
  tap_action:
    action: more-info
  ```
