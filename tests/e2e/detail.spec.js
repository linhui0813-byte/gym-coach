import { expect, test } from "@playwright/test";
import { routineFixture } from "../helpers/routine-fixtures.js";

async function serve(page, routines) {
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ catalogVersion: 1, schemaVersion: 2, count: routines.length, routines })
    })
  );
}

test("opens a safe detail URL and returns with catalog search state intact", async ({ page }) => {
  const routine = routineFixture({ status: "published", id: "safe-routine", title: "Safe Dumbbell Routine" });
  await serve(page, [routine]);
  await page.goto("/?q=dumbbell");

  await page.getByRole("button", { name: "View Safe Dumbbell Routine" }).click();

  await expect(page).toHaveURL(/q=dumbbell.*routine=safe-routine/);
  await expect(page.getByRole("heading", { level: 1, name: "Safe Dumbbell Routine" })).toBeVisible();
  await expect(page.getByText(/Stop if you feel pain/)).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    "https://www.youtube.com/embed/a1B2c3D4e5F"
  );
  await expect(page.getByRole("link", { name: "Open original video" })).toHaveAttribute(
    "rel",
    /noopener/
  );

  await page.getByRole("button", { name: "Back to catalog" }).click();
  await expect(page.getByLabel("Search routines")).toHaveValue("dumbbell");
  await expect(page.locator("[data-routine-id=" + '"safe-routine"' + "]")).toBeVisible();
});

test("falls back safely for embedding-disabled and markup-like content", async ({ page }) => {
  const routine = routineFixture({
    status: "published",
    id: "literal-content",
    title: "Literal <img src=x onerror=alert(1)>",
    availability: "embedding_disabled"
  });
  await serve(page, [routine]);
  await page.goto("/?routine=literal-content");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Literal <img src=x onerror=alert(1)>");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator("img")).toHaveCount(0);
  await expect(page.getByText(/Embedding is disabled/)).toBeVisible();
});
