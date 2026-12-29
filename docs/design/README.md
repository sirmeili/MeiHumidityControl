# Design sources

meiHumidityControl's logo, as the SVG sources everything else is made from. None of them ship with the integration.

| File | What it is |
| --- | --- |
| [`mark.svg`](mark.svg) | The mark: a drop outline in water blue, cut where two swooshes of moving air (in `currentColor`) cross it. Square. Rebuilt as geometry from the owner's design image ([#34](https://github.com/sirmeili/MeiHumidityControl/issues/34)). |
| [`wordmark.svg`](wordmark.svg) | The mark followed by the name in Inter, outlined to paths: "mei" Light and "Humidity" ExtraBold in `currentColor`, "Control" Regular in the blue. |

## Rules both files follow

- **Colour:** the blue is `light-dark(#1F6FB2, #5AB0F0)`, deeper on light backgrounds and lighter on dark. Neutral parts are `currentColor`, so they follow the theme.
- **The meilabs.dev Wordmark rules:** a close-fitting `viewBox`; no `<style>`, scripts, `on…` attributes, `<foreignObject>`, or links to anything but the file's own ids. That keeps the files safe to inline on a meilabs.dev project page. Check them with meilabs-dev's wordmark checker (`.claude/skills/project-page/helper/wordmark.ts`) after any change.

## Changing the mark

`wordmark.svg` holds its own copy of the mark, scaled to 80 units high, because the rules above don't allow it to link to `mark.svg`. Change the mark in both files the same way, then re-export the PNGs (below). Each file's ids are distinct (`mark-gap`, `wordmark-gap`), so both can sit inline on one page.

## The exported PNGs

Home Assistant shows the icon and logo from the integration's [`brand/`](../../custom_components/meihumiditycontrol/brand/) folder: `icon.png` and `icon@2x.png` from `mark.svg`, `logo.png` and `logo@2x.png` from `wordmark.svg`, and `dark_` versions of all four. Export them with `npm run brand` in `card/` ([`card/scripts/export-brand.mjs`](../../card/scripts/export-brand.mjs)). It renders with the card's pinned Chromium, trims each image to its drawing, and fixes the colours: the light images use the deeper blue and `#212121`, the dark ones the lighter blue and `#E1E1E1` (Home Assistant's text colours). The export also writes `readme-logo.png` here: the light logo on a white rounded tile. The README uses it because it reads on GitHub's light and dark themes alike, and HACS's README view would show both images of a light/dark pair. CI re-runs the export and fails if the PNGs differ from the committed ones.
