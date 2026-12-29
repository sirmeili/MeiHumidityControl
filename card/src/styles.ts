import { css, unsafeCSS, type CSSResult } from "lit";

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
/** Each status's own colour variable, set in `statusColors`. */
const STATUS_COLORS: Record<string, string> = {
  idle: "--mhc-idle",
  manual: "--mhc-manual",
  shower: "--mhc-shower",
  not_clearing: "--mhc-not-clearing",
  humid: "--mhc-humid",
  hands_off: "--mhc-hands-off",
};

/** Sets `property` to each status's colour on the elements `selector` picks
 * for that status, e.g. `.status-${status}`. */
export function statusColorRules(selector: (status: string) => string, property: string): CSSResult {
  return unsafeCSS(
    Object.entries(STATUS_COLORS)
      .map(([status, color]) => `${selector(status)} { ${property}: var(${color}); }`)
      .join("\n"),
  );
}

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
  ${statusColorRules((status) => `:host([status="${status}"])`, "--mhc-color")}
  :host([greyed]) {
    --mhc-color: var(--disabled-text-color, #bdbdbd);
  }
  :host {
    --mhc-soft: color-mix(in srgb, var(--mhc-color) 20%, transparent);
    --mhc-text: color-mix(in oklab, var(--mhc-color) 50%, var(--primary-text-color));
  }
`;
