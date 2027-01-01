// The Gauge layout's Run button, labelled with the manual run time from the
// Status sensor.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard } from "./harness";

test("the Run button says how long a manual run lasts", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge" }),
    helperHass({ status: "idle", buttons: true, attributes: { manual_run_time: 35 } }),
  );
  await expect(card.getByRole("button")).toHaveText("Run 35 min");
});

test("the Run button has no minutes when the Status sensor doesn't give them", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge" }),
    helperHass({ status: "idle", buttons: true }),
  );
  await expect(card.getByRole("button")).toHaveText("Run");
});
