import { css } from "lit";

// One colour per status, from the theme's colour variables. They are spaced in
// lightness as well as hue (OKLCH L with the default theme colours: manual 0.84,
// shower 0.76, idle 0.70, not clearing 0.58, humid 0.55, hands off 0.48), so they
// stay apart for colour-blind viewers. `--mhc-color` is the state's colour,
// `--mhc-soft` its tint behind the icon. Override `--mhc-<status>-color` in a theme
// to change one. Each status's own colour is also `--mhc-<status>` (e.g.
// `--mhc-not-clearing`), for drawing runs of several kinds at once.
//
// Text in the state's colour uses `--mhc-text`: the colour mixed half and half
// with the theme's text colour. The light colours (amber, the shower blue) are
// unreadable as text on white on their own (about 1.6:1 and 2.1:1); mixed, every
// state is at least 4.9:1 on white and 6.1:1 on the dark card, while keeping its
// hue. Fills, ticks and icons keep `--mhc-color`.
export const statusColors = css`
  :host {
    --mhc-idle: var(--mhc-idle-color, var(--grey-color, #9e9e9e));
    --mhc-manual: var(--mhc-manual-color, var(--amber-color, #ffc107));
    --mhc-shower: var(
      --mhc-shower-color,
      color-mix(in oklab, var(--blue-color, #2196f3) 70%, white)
    );
    --mhc-not-clearing: var(
      --mhc-not-clearing-color,
      color-mix(in oklab, var(--red-color, #f44336) 90%, black)
    );
    --mhc-humid: var(
      --mhc-humid-color,
      color-mix(in oklab, var(--teal-color, #009688) 90%, black)
    );
    --mhc-hands-off: var(--mhc-hands-off-color, var(--deep-purple-color, #6e41ab));
    --mhc-color: var(--mhc-idle);
  }
  :host([status="manual"]) {
    --mhc-color: var(--mhc-manual);
  }
  :host([status="shower"]) {
    --mhc-color: var(--mhc-shower);
  }
  :host([status="not_clearing"]) {
    --mhc-color: var(--mhc-not-clearing);
  }
  :host([status="humid"]) {
    --mhc-color: var(--mhc-humid);
  }
  :host([status="hands_off"]) {
    --mhc-color: var(--mhc-hands-off);
  }
  :host([greyed]) {
    --mhc-color: var(--disabled-text-color, #bdbdbd);
  }
  :host {
    --mhc-soft: color-mix(in srgb, var(--mhc-color) 20%, transparent);
    --mhc-text: color-mix(in oklab, var(--mhc-color) 50%, var(--primary-text-color));
  }
`;
