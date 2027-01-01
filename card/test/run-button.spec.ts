// The Gauge layout's Run button, labelled with the helper's Manual run time.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, liveReading, mountCard } from "./harness";

test("the Run button follows the manual run time", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge" }),
    helperHass({ status: "idle", buttons: true, manualRunTime: 35 }),
  );
  await expect(card.getByRole("button")).toHaveText("Run 35 min");

  await liveReading(page, "number.bath_fan_manual_run_time", "40");
  await expect(card.getByRole("button")).toHaveText("Run 40 min");
});

test("the Run button has no minutes without a manual run time", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge" }),
    helperHass({ status: "idle", buttons: true }),
  );
  await expect(card.getByRole("button")).toHaveText("Run");
});
