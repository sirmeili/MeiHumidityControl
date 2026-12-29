# Changelog

What changes for you in each release. The GitHub releases list the pull requests.

## Unreleased

### Changed

- **Tapping the card opens History.** Tap, hold and double tap are now set on the card, as on Home Assistant's own cards, with `tap_action`, `hold_action` and `double_tap_action` or in the card's editor. Each takes Home Assistant's standard actions or `history`. The defaults are tap: History, hold: the Status sensor's details, double tap: nothing. Cards set up before this release have no `tap_action`, so their tap changes from the Status sensor's details to History. To get the old tap back, add this to the card:

  ```yaml
  tap_action:
    action: more-info
  ```

  Until the history popup arrives, History opens the Status sensor's details too.
