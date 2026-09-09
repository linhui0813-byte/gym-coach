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
      body: JSON.stringify({ catalogVersion: 4, schemaVersion: 3, count: routines.length, routines })
    })
  );
}

test("catalog and no-results states have no serious accessibility violations", async ({ page }) => {
  await routeCatalog(page, [routineFixture({ status: "published", id: "accessible-routine" })]);
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("1 routine");
  await expectNoHighImpactViolations(page);

  await page.getByLabel("Search routines").fill("no possible match");
  await expect(page.getByText(
    "No published routines match those terms. Try a goal, muscle, equipment, or exercise."
  )).toBeVisible();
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

test("routine detail remains accessible and readable at 390 CSS pixels", async ({ page }) => {
  const routine = routineFixture({ status: "published", id: "accessible-detail" });
  // This fixture tests our page and iframe boundary, not YouTube's changing DOM.
  await page.route(`https://www.youtube.com/embed/${routine.source.videoId}`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="en"><head><title>Source video fixture</title></head><body><main><h1>Source video fixture</h1></main></body></html>'
    })
  );
  routine.blocks[0].exercises[0].notes =
    "Stand tall with the dumbbell at your chest, then sit your hips down and back.";
  routine.blocks[0].exercises[0].evidence.startSeconds = 83;
  routine.blocks[0].exercises[0].demonstrationImage = {
    src: "/media/exercises/accessible-detail/1-1.png",
    alt: "Exercise demonstration: Goblet squat"
  };
  await page.route("**/media/exercises/accessible-detail/1-1.png", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC",
        "base64"
      )
    })
  );
  await routeCatalog(page, [routine]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?routine=accessible-detail");
  await expect(page.getByRole("heading", { level: 1, name: routine.title })).toBeVisible();
  await expect(page.getByRole("link", { name: "Watch demonstration at 1:23" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Exercise demonstration: Goblet squat" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  ).toBe(true);
  const frame = page.locator("iframe");
  await expect(frame).toHaveAttribute("src", `https://www.youtube.com/embed/${routine.source.videoId}`);
  await expect(frame).toHaveAttribute("title", `YouTube video: ${routine.source.videoTitle}`);
  await frame.scrollIntoViewIfNeeded();
  await expect(page.frameLocator("iframe").getByRole("heading", { name: "Source video fixture" })).toBeVisible();
  await expectNoHighImpactViolations(page);
});
