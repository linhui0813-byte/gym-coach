import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { routineFixture } from "../helpers/routine-fixtures.js";

async function expectNoHighImpactViolations(page) {
  const scan = await new AxeBuilder({ page }).analyze();
  const violations = scan.violations.filter(({ impact }) => impact === "serious" || impact === "critical");
  expect(violations).toEqual([]);
}

function routeCatalog(page, routines) {
  return page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ catalogVersion: 1, schemaVersion: 2, count: routines.length, routines })
    })
  );
}

test("catalog and no-results states have no serious accessibility violations", async ({ page }) => {
  await routeCatalog(page, [routineFixture({ status: "published", id: "accessible-routine" })]);
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("1 routine");
  await expectNoHighImpactViolations(page);

  await page.getByLabel("Search routines").fill("no possible match");
  await expect(page.getByText("No routines match your search.")).toBeVisible();
  await expectNoHighImpactViolations(page);
});

test("empty and data-error states have no serious accessibility violations", async ({ page }) => {
  await routeCatalog(page, []);
  await page.goto("/");
  await expect(page.getByText("No published routines are available yet.")).toBeVisible();
  await expectNoHighImpactViolations(page);

  await page.unroute("**/data/catalog.json");
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({ contentType: "application/json", body: "{}" })
  );
  await page.reload();
  await expect(page.getByText("Routine data could not be loaded.")).toBeVisible();
  await expectNoHighImpactViolations(page);
});

test("routine detail has no serious accessibility violations", async ({ page }) => {
  const routine = routineFixture({ status: "published", id: "accessible-detail" });
  await routeCatalog(page, [routine]);
  await page.goto("/?routine=accessible-detail");
  await expect(page.getByRole("heading", { level: 1, name: routine.title })).toBeVisible();
  await expectNoHighImpactViolations(page);
});
