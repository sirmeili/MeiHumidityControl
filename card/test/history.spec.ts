// The history popup: what tapping the card opens. The last 24 hours of
// bathroom humidity and the reference, from stubbed history replies and live
// readings, the running run, hovering the graph, and closing it.

import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  cardConfig,
  dialogsClosed,
  helperHass,
  historyCalls,
  historyOf,
  historyPopup,
  liveReading,
  mountCard,
  pressBack,
  setSafeAreaInsets,
  type HelperOptions,
  type Insets,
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

/** A shower run that started 18 minutes ago, clear at 62%, peak 86%. */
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
  await expect(popup.getByText("clear at 62%")).toBeVisible();
});

test("a running run with no stop target has no stop line or key", async ({ page }) => {
  const popup = await openPopup(page, {
    ...SHOWER_RUN,
    attributes: { ...SHOWER_RUN.attributes, stop_target: null },
  });
  await expect(popup.locator("svg rect.run")).toHaveCount(1);
  await expect(popup.locator("svg line.stop")).toHaveCount(0);
  await expect(popup.locator(".key-stop")).toHaveCount(0);
  await expect(popup).not.toContainText(/clear at|stop at|off at/i);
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

/** A run log entry as the Status sensor's `run_log` carries it: it started
 * `startAgo` minutes ago and ended `endAgo` minutes ago. */
function logged(
  kind: string,
  startAgo: number,
  endAgo: number,
  end_reason: string,
  decision: string,
  peak: number | null = 80,
) {
  return {
    kind,
    start: new Date(NOW - startAgo * 60_000).toISOString(),
    end: new Date(NOW - endAgo * 60_000).toISOString(),
    peak,
    end_reason,
    decision,
    not_clearing_at: null,
  };
}

/** The day's run log: a shower run 6 hours ago, a humid run 3 hours ago and a
 * manual run an hour ago, oldest first. */
const RUN_LOG = [
  logged("shower", 6 * 60 + 12, 6 * 60 - 30, "settled", "Off: settled at 66%, 24% below the peak", 90),
  logged("humid", 3 * 60, 3 * 60 - 25, "back_to_reference", "Off: back within 5% of the bedroom", 68),
  logged("manual", 60, 40, "time_up", "Off: manual run time of 20 min is up", 61),
];

test("each logged run is shaded in its status colour", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { run_log: RUN_LOG } });
  await page.evaluate(() => {
    document.body.style.setProperty("--mhc-shower-color", "rgb(1, 1, 1)");
    document.body.style.setProperty("--mhc-humid-color", "rgb(2, 2, 2)");
    document.body.style.setProperty("--mhc-manual-color", "rgb(3, 3, 3)");
  });
  const bands = popup.locator("svg rect.run");
  await expect(bands).toHaveCount(3);
  const shower = bands.nth(0);
  await expect(shower).toHaveAttribute("aria-label", "Shower run, ended");
  // 6 h 12 min ago to 5 h 30 min ago, of the 24 hours.
  expect(Number(await shower.getAttribute("x"))).toBeCloseTo(1000 * (1 - 372 / 1440), 1);
  expect(Number(await shower.getAttribute("width"))).toBeCloseTo(1000 * (42 / 1440), 0);
  await expect(shower).toHaveCSS("fill", "rgb(1, 1, 1)");
  await expect(bands.nth(1)).toHaveAttribute("aria-label", "Humid run, ended");
  await expect(bands.nth(1)).toHaveCSS("fill", "rgb(2, 2, 2)");
  await expect(bands.nth(2)).toHaveAttribute("aria-label", "Manual run, ended");
  await expect(bands.nth(2)).toHaveCSS("fill", "rgb(3, 3, 3)");
});

test("the run list shows each logged run, newest first, with how it ended", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { run_log: RUN_LOG } });
  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveText(/20:40\s*Manual run\s*· 20 min · peak 61%\s*ended: time up/);
  await expect(rows.nth(1)).toHaveText(
    /18:40\s*Humid run\s*· 25 min · peak 68%\s*ended: back to the reference/,
  );
  await expect(rows.nth(2)).toHaveText(/15:28\s*Shower run\s*· 42 min · peak 90%\s*ended: settled/);
});

test("a logged run's row has its decision text as its tooltip", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { run_log: RUN_LOG } });
  const rows = popup.getByRole("listitem");
  await expect(rows.nth(0)).toHaveAttribute("title", "Off: manual run time of 20 min is up");
  await expect(rows.nth(2)).toHaveAttribute("title", "Off: settled at 66%, 24% below the peak");
});

for (const [reason, words] of [
  ["settled", "settled"],
  ["back_to_reference", "back to the reference"],
  ["not_helping", "not helping"],
  ["not_clear_in_time", "not clear in time"],
  ["time_up", "time up"],
  ["extra_time_up", "extra time up"],
  ["overall_cap", "overall cap"],
  ["stopped", "stopped"],
  ["turned_off_by_hand", "turned off by hand"],
  ["hands_off", "hands off"],
]) {
  test(`a run that ended with ${reason} says "ended: ${words}"`, async ({ page }) => {
    const popup = await openPopup(page, {
      attributes: { run_log: [logged("shower", 90, 60, reason, "Off: …")] },
    });
    await expect(popup.getByRole("listitem")).toContainText(`ended: ${words}`);
  });
}

test("a logged shower run turns red from when it went not clearing, in one row", async ({ page }) => {
  const run = {
    ...logged("shower", 3 * 60, 60, "extra_time_up", "Off: still 82% after 60 min of extra run time", 85),
    not_clearing_at: new Date(NOW - 2 * 60 * 60_000).toISOString(),
  };
  const popup = await openPopup(page, { attributes: { run_log: [run] } });
  await page.evaluate(() => {
    document.body.style.setProperty("--mhc-shower-color", "rgb(1, 1, 1)");
    document.body.style.setProperty("--mhc-not-clearing-color", "rgb(9, 9, 9)");
  });
  // Shower colour from 3 hours ago to 2 hours ago, then red to its end an hour ago.
  const shower = popup.locator("svg rect.run");
  await expect(shower).toHaveCount(1);
  expect(Number(await shower.getAttribute("x"))).toBeCloseTo(1000 * (1 - 180 / 1440), 1);
  expect(Number(await shower.getAttribute("width"))).toBeCloseTo(1000 * (60 / 1440), 0);
  await expect(shower).toHaveCSS("fill", "rgb(1, 1, 1)");
  const red = popup.locator("svg rect.not-clearing");
  await expect(red).toHaveCount(1);
  await expect(red).toHaveAttribute("aria-label", "Shower run, not clearing");
  expect(Number(await red.getAttribute("x"))).toBeCloseTo(1000 * (1 - 120 / 1440), 1);
  expect(Number(await red.getAttribute("width"))).toBeCloseTo(1000 * (60 / 1440), 0);
  await expect(red).toHaveCSS("fill", "rgb(9, 9, 9)");

  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveText(
    /18:40\s*Shower run · not clearing\s*· 2 h · peak 85%\s*ended: extra time up/,
  );
});

test("the running shower run's band turns red once it is not clearing", async ({ page }) => {
  const popup = await openPopup(page, {
    ...SHOWER_RUN,
    status: "not_clearing",
    attributes: {
      ...SHOWER_RUN.attributes,
      alert_sent: true,
      not_clearing_at: new Date(NOW - 6 * 60_000).toISOString(),
    },
  });
  await page.evaluate(() => {
    document.body.style.setProperty("--mhc-shower-color", "rgb(1, 1, 1)");
    document.body.style.setProperty("--mhc-not-clearing-color", "rgb(9, 9, 9)");
  });
  // Shower colour from 18 minutes ago, red from 6 minutes ago up to now.
  const shower = popup.locator("svg rect.run");
  expect(Number(await shower.getAttribute("x"))).toBeCloseTo(1000 * (1 - 18 / 1440), 1);
  expect(Number(await shower.getAttribute("width"))).toBeCloseTo(1000 * (12 / 1440), 0);
  await expect(shower).toHaveCSS("fill", "rgb(1, 1, 1)");
  const red = popup.locator("svg rect.not-clearing");
  expect(Number(await red.getAttribute("x"))).toBeCloseTo(1000 * (1 - 6 / 1440), 1);
  expect(Number(await red.getAttribute("width"))).toBeCloseTo(1000 * (6 / 1440), 0);
  await expect(red).toHaveCSS("fill", "rgb(9, 9, 9)");
  await expect(popup.getByRole("listitem")).toContainText("Shower run · not clearing");
});

for (const [reason, kind, words, name] of [
  ["became_shower", "shower", "became a shower run", "Shower run"],
  ["became_humid", "humid", "became a humid run", "Humid run"],
]) {
  test(`a manual run that ${words} shows as two bands side by side and two rows`, async ({ page }) => {
    const popup = await openPopup(page, {
      attributes: {
        run_log: [
          logged("manual", 90, 70, reason, "Manual run time up, humidity 82% is above the 80% limit", 82),
          logged(kind, 70, 40, "settled", "Off: settled at 66%, 16% below the peak", 84),
        ],
      },
    });
    const bands = popup.locator("svg rect.run");
    await expect(bands).toHaveCount(2);
    await expect(bands.nth(0)).toHaveAttribute("aria-label", "Manual run, ended");
    await expect(bands.nth(1)).toHaveAttribute("aria-label", `${name}, ended`);
    // Side by side: the second starts where the first ends.
    const x = Number(await bands.nth(0).getAttribute("x"));
    const width = Number(await bands.nth(0).getAttribute("width"));
    expect(Number(await bands.nth(1).getAttribute("x"))).toBeCloseTo(x + width, 1);

    const rows = popup.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveText(new RegExp(`20:30\\s*${name}\\s*· 30 min · peak 84%\\s*ended: settled`));
    await expect(rows.nth(1)).toHaveText(new RegExp(`20:10\\s*Manual run\\s*· 20 min · peak 82%\\s*ended: ${words}`));
  });
}

/** A hands-off stretch as the run log carries it; `endAgo` null while still
 * hands off. */
function handsOff(startAgo: number, endAgo: number | null) {
  return {
    kind: "hands_off",
    start: new Date(NOW - startAgo * 60_000).toISOString(),
    end: endAgo === null ? null : new Date(NOW - endAgo * 60_000).toISOString(),
    peak: null,
    end_reason: null,
    decision: null,
    not_clearing_at: null,
  };
}

test("a hands-off stretch is drawn as a faint hatched band labelled hands off, with no row", async ({ page }) => {
  const popup = await openPopup(page, {
    attributes: {
      run_log: [
        logged("shower", 5 * 60, 4 * 60, "hands_off", "Hands off: automatic control turned off", 88),
        handsOff(4 * 60, 2 * 60),
      ],
    },
  });
  const band = popup.locator("svg rect.hands-off");
  await expect(band).toHaveCount(1);
  await expect(band).toHaveAttribute("aria-label", "hands off");
  // 4 hours ago to 2 hours ago.
  expect(Number(await band.getAttribute("x"))).toBeCloseTo(1000 * (1 - 240 / 1440), 1);
  expect(Number(await band.getAttribute("width"))).toBeCloseTo(1000 * (120 / 1440), 0);
  // Hatched: filled with a pattern, not a colour.
  await expect(band).toHaveCSS("fill", /url\(/);
  await expect(popup.locator("svg pattern line")).toHaveCount(1);
  await expect(popup.getByText("hands off", { exact: true })).toBeVisible();
  // Only the run it ended has a row, and it isn't a run band.
  await expect(popup.locator("svg rect.run")).toHaveCount(1);
  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveText(/Shower run\s*· 1 h · peak 88%\s*ended: hands off/);
});

test("a hands-off stretch still going is drawn up to now, from the window's start at most", async ({ page }) => {
  const popup = await openPopup(page, { status: "hands_off", attributes: { run_log: [handsOff(30 * 60, null)] } });
  const band = popup.locator("svg rect.hands-off");
  await expect(band).toHaveCount(1);
  expect(Number(await band.getAttribute("x"))).toBeCloseTo(0, 1);
  expect(Number(await band.getAttribute("width"))).toBeCloseTo(1000, 0);
  await expect(popup.getByRole("listitem")).toHaveCount(0);
  await expect(popup.getByText("No runs in the last 24 hours")).toBeVisible();
});

test("the running run is listed above the logged runs", async ({ page }) => {
  const popup = await openPopup(page, {
    ...SHOWER_RUN,
    attributes: { ...SHOWER_RUN.attributes, run_log: RUN_LOG },
  });
  const rows = popup.getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("running");
  await expect(rows.nth(1)).toContainText("Manual run");
  await expect(popup.locator("svg rect.run")).toHaveCount(4);
});

test("a logged run without a peak leaves the peak out of its row", async ({ page }) => {
  const popup = await openPopup(page, {
    attributes: { run_log: [logged("manual", 90, 60, "stopped", "Off: stopped", null)] },
  });
  await expect(popup.getByRole("listitem")).toHaveText(/Manual run\s*· 30 min\s*ended: stopped/);
});

test("hovering a row points at its run on the graph", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { run_log: RUN_LOG } });
  const humid = popup.locator("svg rect.run").nth(1);
  await popup.getByRole("listitem").nth(1).hover();
  await expect(humid).toHaveClass(/pointed/);
  await expect(popup.locator("svg rect.run.pointed")).toHaveCount(1);
  // The cursor sits on the run, and the tooltip names it.
  const cursor = popup.locator("svg line.cursor");
  const x = Number(await cursor.getAttribute("x1"));
  const left = Number(await humid.getAttribute("x"));
  expect(x).toBeGreaterThanOrEqual(left);
  expect(x).toBeLessThanOrEqual(left + Number(await humid.getAttribute("width")));
  await expect(popup.getByRole("tooltip")).toContainText("Humid run");

  await page.mouse.move(0, 0);
  await expect(popup.locator("svg rect.run.pointed")).toHaveCount(0);
  await expect(popup.getByRole("tooltip")).toHaveCount(0);
});

/** Moves the pointer over the popup's graph, `fraction` of the way along. */
async function hoverGraph(page: Page, fraction: number) {
  const box = (await historyPopup(page).locator("svg").boundingBox())!;
  await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
}

test("hovering the graph shows the time, humidity and reference there", async ({ page }) => {
  const popup = await openPopup(page, { referenceFriendlyName: "Bedroom humidity" });
  // Halfway along: 12 hours ago, 09:40, humidity 60% and the reference 55%.
  await hoverGraph(page, 0.5);
  const tip = popup.getByRole("tooltip");
  await expect(tip).toContainText(/09:[34]\d/);
  await expect(tip).toContainText("60%");
  await expect(tip).toContainText("Bedroom 55%");
  await expect(tip).not.toContainText("run");
  // Six hours ago, the shower's 90%.
  await hoverGraph(page, 0.75 + 5 / (24 * 60));
  await expect(tip).toContainText("90%");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
});

test("hovering the graph during the running run names the run", async ({ page }) => {
  const popup = await openPopup(page, SHOWER_RUN);
  await hoverGraph(page, 1 - 5 / (24 * 60));
  await expect(popup.getByRole("tooltip")).toContainText("Shower run");
});

test("hovering the graph after a shower run went not clearing names it not clearing", async ({ page }) => {
  const popup = await openPopup(page, {
    ...SHOWER_RUN,
    status: "not_clearing",
    attributes: {
      ...SHOWER_RUN.attributes,
      alert_sent: true,
      not_clearing_at: new Date(NOW - 6 * 60_000).toISOString(),
    },
  });
  const tip = popup.getByRole("tooltip");
  // 12 minutes ago: still a shower run.
  await hoverGraph(page, 1 - 12 / (24 * 60));
  await expect(tip).toContainText("Shower run");
  await expect(tip).not.toContainText("not clearing");
  // 3 minutes ago: past its not clearing time.
  await hoverGraph(page, 1 - 3 / (24 * 60));
  await expect(tip).toContainText("Shower run · not clearing");
});

test("hovering a logged shower run's graph after it went not clearing names it not clearing", async ({ page }) => {
  const run = {
    ...logged("shower", 3 * 60, 60, "extra_time_up", "Off: still 82% after 60 min of extra run time", 85),
    not_clearing_at: new Date(NOW - 2 * 60 * 60_000).toISOString(),
  };
  const popup = await openPopup(page, { attributes: { run_log: [run] } });
  const tip = popup.getByRole("tooltip");
  await hoverGraph(page, 1 - 150 / (24 * 60));
  await expect(tip).toContainText("Shower run");
  await expect(tip).not.toContainText("not clearing");
  await hoverGraph(page, 1 - 90 / (24 * 60));
  await expect(tip).toContainText("Shower run · not clearing");
});

test("a run that began before the 24 hours is drawn from the window's start", async ({ page }) => {
  // Began 30 hours ago, ended 23 h 30 min ago: half an hour of it is in the window.
  const popup = await openPopup(page, {
    attributes: { run_log: [logged("humid", 30 * 60, 23 * 60 + 30, "not_helping", "Off: not helping")] },
  });
  const band = popup.locator("svg rect.run");
  expect(Number(await band.getAttribute("x"))).toBeCloseTo(0, 1);
  expect(Number(await band.getAttribute("width"))).toBeCloseTo(1000 * (30 / 1440), 0);
  // Its row keeps its real start, and pointing at it lands in the part shown:
  // the middle of 21:40 to 22:10 yesterday.
  const row = popup.getByRole("listitem");
  await expect(row).toContainText("15:40");
  await row.hover();
  await expect(popup.getByRole("tooltip")).toContainText("21:55");
});

test("without a reference there is no reference line", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { reference_sensor: null } });
  expect(await historyCalls(page)).toEqual([
    expect.objectContaining({ entity_ids: [HUMIDITY_ID] }),
  ]);
  await expect(popup.locator("svg path.humidity")).toHaveCount(1);
  await expect(popup.locator("svg path.reference")).toHaveCount(0);
  await hoverGraph(page, 0.5);
  await expect(popup.getByRole("tooltip")).toContainText("60%");
  await expect(popup.getByRole("tooltip")).not.toContainText("55%");
});

test("while the reference is paused, its line is drawn as the Graph layout draws it", async ({ page }) => {
  const popup = await openPopup(page, { attributes: { reference_paused: true } });
  const reference = popup.locator("svg path.reference");
  await expect(reference).toHaveCount(1);
  await expect(reference).toHaveClass(/paused/);
  await expect(reference).toHaveCSS("stroke-dasharray", "2px, 3px");
});

test("if history can't be read, the popup fills from live readings", async ({ page }) => {
  const popup = await openPopup(page, {}, { history: "fail" });
  const humidity = popup.locator("svg path.humidity");
  await expect(humidity).toHaveCount(1);
  await page.clock.setFixedTime(NOW + 60_000);
  await liveReading(page, HUMIDITY_ID, "70");
  await expect(humidity).toHaveAttribute("d", /^M[\d.]+,[\d.]+ L1000\.0,[\d.]+ H1000\.0$/);
});

test("the popup's title is the card's title, and its key names the reference as the card does", async ({ page }) => {
  const popup = await openPopup(page, {}, day(), { name: "Master bath", reference_name: "Landing" });
  await expect(popup.getByRole("heading", { name: "Master bath" })).toBeVisible();
  await expect(popup).toContainText("Landing (reference)");
});

test("Esc closes the popup", async ({ page }) => {
  const popup = await openPopup(page);
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
});

test("Back closes the popup: Home Assistant's dialog manager closes it", async ({ page }) => {
  const popup = await openPopup(page);
  await pressBack(page);
  await expect(popup).toBeHidden();
  await expect.poll(() => dialogsClosed(page)).toEqual(["mei-humidity-control-history"]);
});

test("the close button closes the popup, and it opens again", async ({ page }) => {
  const popup = await openPopup(page);
  await popup.getByRole("button", { name: "Close" }).click();
  await expect(popup).toBeHidden();
  await page.locator("mei-humidity-control-card ha-card").click();
  await expect(popup).toBeVisible();
});

test("on a narrow screen the popup fills it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const popup = await openPopup(page);
  expect(await popup.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });
});

test("on a wide screen the popup doesn't fill it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const popup = await openPopup(page);
  const box = (await popup.boundingBox())!;
  expect(box.width).toBeLessThan(1280);
  expect(box.height).toBeLessThan(900);
});

interface Phone {
  name: string;
  screen: { width: number; height: number };
  insets: Insets;
}

/** Phone screens with system bars: the status bar on top and the gesture bar
 * below, and in landscape a camera cutout and a button bar at the sides. */
const PHONES: Phone[] = [
  {
    name: "a phone",
    screen: { width: 390, height: 844 },
    insets: { top: 48, right: 10, bottom: 34, left: 14 },
  },
  {
    name: "a landscape phone",
    screen: { width: 844, height: 390 },
    insets: { top: 24, right: 48, bottom: 20, left: 40 },
  },
];

/** Opens the popup on `phone`, with its insets set on the page. */
async function openPopupOnPhone(page: Page, phone: Phone, helper: HelperOptions = {}) {
  await page.setViewportSize(phone.screen);
  const popup = await openPopup(page, helper);
  await setSafeAreaInsets(page, phone.insets);
  return popup;
}

/** What of the popup's content is under the system bars: the elements found
 * there, other than the popup's own background. */
async function contentUnderSystemBars(popup: Locator, insets: Insets): Promise<string[]> {
  return popup.evaluate((dialog, insets) => {
    const root = dialog.getRootNode() as ShadowRoot;
    const found = new Set<string>();
    for (let y = 1; y < innerHeight; y += 4) {
      for (let x = 1; x < innerWidth; x += 4) {
        const safe =
          x >= insets.left &&
          x < innerWidth - insets.right &&
          y >= insets.top &&
          y < innerHeight - insets.bottom;
        if (safe) continue;
        const element = root.elementFromPoint(x, y);
        if (element !== dialog) found.add(element?.outerHTML.slice(0, 60) ?? "nothing");
      }
    }
    return [...found];
  }, insets);
}

for (const phone of PHONES) {
  const { name, screen, insets } = phone;
  test(`on ${name} the popup fills the screen with its content clear of the system bars`, async ({ page }) => {
    const popup = await openPopupOnPhone(page, phone);
    expect(await popup.boundingBox()).toEqual({ x: 0, y: 0, ...screen });
    const close = (await popup.getByRole("button", { name: "Close" }).boundingBox())!;
    expect(close.y).toBeGreaterThanOrEqual(insets.top);
    expect(close.x).toBeGreaterThanOrEqual(insets.left);
    expect(await contentUnderSystemBars(popup, insets)).toEqual([]);
  });
}

/** A day with enough runs to scroll the popup on any phone. */
const MANY_RUNS = Array.from({ length: 20 }, (_, i) =>
  logged("manual", (21 - i) * 60, (21 - i) * 60 - 20, "time_up", "Off: manual run time of 20 min is up", 61),
);

for (const phone of PHONES) {
  const { name, screen, insets } = phone;
  test(`on ${name} the popup's content stays clear of the system bars while scrolling`, async ({ page }) => {
    const popup = await openPopupOnPhone(page, phone, { attributes: { run_log: MANY_RUNS } });
    const lastRun = popup.getByRole("listitem").last();
    await page.mouse.move(screen.width / 2, screen.height / 2);

    // Part way, so content is cut off at both the top and the bottom.
    const before = (await lastRun.boundingBox())!.y;
    await page.mouse.wheel(0, 200);
    await expect.poll(async () => (await lastRun.boundingBox())!.y).toBe(before - 200);
    expect(await contentUnderSystemBars(popup, insets)).toEqual([]);

    // To the end.
    await page.mouse.wheel(0, 5000);
    await expect
      .poll(async () => {
        const box = (await lastRun.boundingBox())!;
        return box.y + box.height;
      })
      .toBeLessThanOrEqual(screen.height - insets.bottom);
    expect(await contentUnderSystemBars(popup, insets)).toEqual([]);
  });
}
