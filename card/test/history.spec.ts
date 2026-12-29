// The history popup: what tapping the card opens. The last 24 hours of
// bathroom humidity and the reference, from stubbed history replies and live
// readings, the running run, hovering the graph, and closing it.

import { expect, test, type Page } from "@playwright/test";

import {
  cardConfig,
  helperHass,
  historyCalls,
  historyOf,
  historyPopup,
  liveReading,
  mountCard,
  type HelperOptions,
  type MountOptions,
} from "./harness";

const HUMIDITY_ID = "sensor.bath_humidity";
const REFERENCE_ID = "sensor.bedroom_humidity";
const HOUR = 60 * 60 * 1000;

/** The page's clock, fixed (timers still run). */
const NOW = Date.parse("2026-12-29T21:40:00Z");

test.use({ timezoneId: "UTC", locale: "en-GB" });

/** A day's readings: humidity 60% all day with a shower peak of 90% 6 hours
 * ago, the reference 55% all day. */
function day(): MountOptions {
  return {
    history: {
      [HUMIDITY_ID]: historyOf(NOW, [
        [24 * 60 + 5, 60],
        [6 * 60 + 10, 60],
        [6 * 60, 90],
        [5 * 60, 60],
      ]),
      [REFERENCE_ID]: historyOf(NOW, [[24 * 60 + 5, 55]]),
    },
  };
}

/** Mounts the card on `layout` with the clock fixed at NOW, taps it, and
 * returns the popup. */
async function openPopup(
  page: Page,
  helper: HelperOptions = {},
  options: MountOptions = day(),
  config: Record<string, unknown> = {},
) {
  await page.clock.setFixedTime(NOW);
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", ...config }),
    helperHass({ now: NOW, ...helper }),
    options,
  );
  await card.locator("ha-card").click();
  const popup = historyPopup(page);
  await expect(popup).toBeVisible();
  return popup;
}

test("the popup reads the last 24 hours of humidity and the reference from history", async ({ page }) => {
  const popup = await openPopup(page);
  expect(await historyCalls(page)).toEqual([
    expect.objectContaining({
      start_time: new Date(NOW - 24 * HOUR).toISOString(),
      end_time: new Date(NOW).toISOString(),
      entity_ids: [HUMIDITY_ID, REFERENCE_ID],
    }),
  ]);
  // The humidity line runs from the window's start to now.
  const humidity = popup.locator("svg path.humidity");
  await expect(humidity).toHaveCount(1);
  const d = (await humidity.getAttribute("d"))!;
  expect(d).toMatch(/^M0\.0,/);
  expect(d).toMatch(/ H1000\.0$/);
  await expect(popup.locator("svg path.reference")).toHaveCount(1);
});

test("the popup adds live readings while it is open", async ({ page }) => {
  const popup = await openPopup(page);
  const humidity = popup.locator("svg path.humidity");
  const before = (await humidity.getAttribute("d"))!;
  await page.clock.setFixedTime(NOW + 60_000);
  await liveReading(page, HUMIDITY_ID, "80");
  await expect(humidity).not.toHaveAttribute("d", before);
  const after = (await humidity.getAttribute("d"))!;
  // One more reading, at the right-hand end, higher up than the day's 60%.
  expect(after.split(" L").length).toBe(before.split(" L").length + 1);
  expect(after).toMatch(/ L1000\.0,[\d.]+ H1000\.0$/);
});

/** A shower run that started 18 minutes ago, stopping at 62%, peak 86%. */
const SHOWER_RUN: HelperOptions = {
  status: "shower",
  attributes: {
    humidity: 84,
    started_at: new Date(NOW - 18 * 60_000).toISOString(),
    stop_target: 62,
    peak_humidity: 86,
    fan_on: true,
  },
};

for (const [status, kind, color] of [
  ["shower", "Shower run", "--mhc-shower-color"],
  ["humid", "Humid run", "--mhc-humid-color"],
  ["manual", "Manual run", "--mhc-manual-color"],
  ["not_clearing", "Shower run", "--mhc-not-clearing-color"],
]) {
  test(`a running ${status} run is shaded in its status colour up to now`, async ({ page }) => {
    const popup = await openPopup(page, { ...SHOWER_RUN, status });
    // A theme's colour for the status, which the shading follows.
    await page.evaluate((color) => document.body.style.setProperty(color, "rgb(1, 2, 3)"), color);
    const band = popup.locator("svg rect.run");
    await expect(band).toHaveCount(1);
    await expect(band).toHaveAttribute("aria-label", new RegExp(kind));
    // 18 minutes of the 24 hours, up to now at the right-hand end.
    expect(Number(await band.getAttribute("x"))).toBeCloseTo(987.5, 1);
    expect(Number(await band.getAttribute("width"))).toBeCloseTo(12.5, 1);
    await expect(band).toHaveCSS("fill", "rgb(1, 2, 3)");
  });
}

test("the running run's stop line is drawn from its start", async ({ page }) => {
  const popup = await openPopup(page, SHOWER_RUN);
  const stop = popup.locator("svg line.stop");
  await expect(stop).toHaveCount(1);
  expect(Number(await stop.getAttribute("x1"))).toBeCloseTo(987.5, 1);
  await expect(popup.getByText("stop at 62%")).toBeVisible();
});

test("the run list shows the running run: running, minutes so far and peak", async ({ page }) => {
  const popup = await openPopup(page, SHOWER_RUN);
  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("21:22");
  await expect(rows).toContainText("Shower run");
  await expect(rows).toContainText("18 min so far");
  await expect(rows).toContainText("peak 86%");
  await expect(rows).toContainText("running");
});

test("with no run going, nothing is shaded and the run list is empty", async ({ page }) => {
  const popup = await openPopup(page);
  await expect(popup.locator("svg rect.run")).toHaveCount(0);
  await expect(popup.locator("svg line.stop")).toHaveCount(0);
  await expect(popup.getByRole("listitem")).toHaveCount(0);
  await expect(popup.getByText("No runs in the last 24 hours")).toBeVisible();
});
