import { css } from "lit";

// One colour per status, from the theme's colour variables. They are spaced in
// lightness as well as hue (OKLCH L with the default theme colours: manual 0.84,
// shower 0.76, idle 0.70, not clearing 0.58, humid 0.55, hands off 0.48), so they
// stay apart for colour-blind viewers. `--mhc-color` is the state's colour,
// `--mhc-soft` its tint behind the icon. Override `--mhc-<status>-color` in a theme
// to change one.
export const statusColors = css`
  :host {
    --mhc-color: var(--mhc-idle-color, var(--grey-color, #9e9e9e));
  }
  :host([status="manual"]) {
    --mhc-color: var(--mhc-manual-color, var(--amber-color, #ffc107));
  }
  :host([status="shower"]) {
    --mhc-color: var(
      --mhc-shower-color,
      color-mix(in oklab, var(--blue-color, #2196f3) 70%, white)
    );
  }
  :host([status="not_clearing"]) {
    --mhc-color: var(
      --mhc-not-clearing-color,
      color-mix(in oklab, var(--red-color, #f44336) 90%, black)
    );
  }
  :host([status="humid"]) {
    --mhc-color: var(
      --mhc-humid-color,
      color-mix(in oklab, var(--teal-color, #009688) 90%, black)
    );
  }
  :host([status="hands_off"]) {
    --mhc-color: var(--mhc-hands-off-color, var(--deep-purple-color, #6e41ab));
  }
  :host([greyed]) {
    --mhc-color: var(--disabled-text-color, #bdbdbd);
  }
  :host {
    --mhc-soft: color-mix(in srgb, var(--mhc-color) 20%, transparent);
  }
`;
