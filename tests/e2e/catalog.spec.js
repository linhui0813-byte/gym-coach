import { expect, test } from "@playwright/test";
import { routineFixture } from "../helpers/routine-fixtures.js";

test("loads the real generated empty catalog without confusing it with an error", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("0 routines");
  await expect(page.getByText("No published routines are available yet.")).toBeVisible();
  await expect(page.locator("body")).not.toHaveCSS("overflow-x", "scroll");
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(hasHorizontalOverflow).toBe(false);
});

test("renders published fixture cards in stable order with keyboard-accessible actions", async ({ page }) => {
  const alpha = routineFixture({ status: "published", id: "alpha", title: "Alpha workout" });
  const zulu = routineFixture({ status: "published", id: "zulu", title: "Zulu workout" });
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ catalogVersion: 1, schemaVersion: 2, count: 2, routines: [zulu, alpha] })
    })
  );

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("2 routines");
  await expect(page.locator("[data-routine-id]")).toHaveCount(2);
  await expect(page.locator("[data-routine-id]").first()).toHaveAttribute("data-routine-id", "alpha");
  await page.keyboard.press("Tab");
  await expect(page.locator(":focus")).toBeVisible();
  await expect(page.getByRole("button", { name: "View Alpha workout" })).toBeVisible();
});
