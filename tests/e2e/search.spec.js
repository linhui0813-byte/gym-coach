import { expect, test } from "@playwright/test";
import { routineFixture } from "../helpers/routine-fixtures.js";

function catalog() {
  const dumbbell = routineFixture({
    status: "published",
    id: "dumbbell-workout",
    title: "Dumbbell Strength Workout",
    durationMinutes: 20,
    equipment: ["dumbbell"],
    goals: ["strength"]
  });
  const legs = routineFixture({
    status: "published",
    id: "beginner-legs",
    title: "Beginner Legs",
    durationMinutes: 25,
    equipment: ["none"],
    goals: ["conditioning"]
  });
  legs.blocks[0].exercises[0].name = "Reverse lunge";
  legs.blocks[0].exercises[0].aliases = [];
  const cardio = routineFixture({
    status: "published",
    id: "cardio-intervals",
    title: "Cardio Intervals",
    durationMinutes: 35,
    format: "interval",
    workoutType: "cardio",
    equipment: ["none"],
    goals: ["conditioning"]
  });
  cardio.blocks[0].exercises[0].name = "High knees";
  cardio.blocks[0].exercises[0].aliases = [];
  return { catalogVersion: 4, schemaVersion: 3, count: 3, routines: [dumbbell, legs, cardio] };
}

async function serveCatalog(page) {
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(catalog()) })
  );
}

async function serveSingleRoutine(page) {
  const routine = routineFixture({
    status: "published",
    id: "source-cover",
    title: "Source Cover Routine"
  });
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ catalogVersion: 4, schemaVersion: 3, count: 1, routines: [routine] })
    })
  );
  await page.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC",
        "base64"
      )
    })
  );
}

test("keeps the source cover visible and responsive without blocking the routine action", async ({ page }) => {
  await serveSingleRoutine(page);
  await page.setViewportSize({ width: 1330, height: 900 });
  await page.goto("/");

  const cover = page.locator(".routine-card__cover");
  const body = page.locator(".routine-card__body");
  await expect(cover).toHaveAttribute(
    "src",
    "https://i.ytimg.com/vi/a1B2c3D4e5F/maxresdefault.jpg"
  );
  await expect(cover).toHaveAttribute("alt", "Video cover: Fixture source video");

  const desktopCover = await cover.boundingBox();
  const desktopBody = await body.boundingBox();
  expect(desktopCover.x + desktopCover.width).toBeLessThanOrEqual(desktopBody.x + 1);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileCover = await cover.boundingBox();
  const mobileBody = await body.boundingBox();
  expect(mobileCover.y + mobileCover.height).toBeLessThanOrEqual(mobileBody.y + 1);

  await page.getByRole("button", { name: "View Source Cover Routine" }).click();
  await expect(page).toHaveURL(/\?routine=source-cover$/);
});

test("does not present edited video length as routine duration", async ({ page }) => {
  await serveCatalog(page);

  await page.goto("/");

  await expect(page.getByLabel("Duration")).toHaveCount(0);
  await expect(page.getByLabel("Search routines")).toHaveAttribute(
    "placeholder",
    "Search by goal, muscle, equipment, or exercise"
  );
  await expect(page.locator("[data-routine-id=dumbbell-workout]")).not.toContainText("20 min");
  await page.locator("[data-routine-id=dumbbell-workout] [data-open-routine]").click();
  await expect(page.locator(".detail-overview")).not.toContainText("20 min");
});

test("shows deterministic closest matches while keeping selected filters exact", async ({ page }) => {
  await serveCatalog(page);
  await page.goto("/");

  await page.getByLabel("Search routines").fill("legs dumbbell workout");
  await expect(page.getByRole("heading", { name: "Closest published routines" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("2 closest routines");
  await expect(page.locator("[data-routine-id]")).toHaveCount(2);

  await page.getByLabel("Equipment").selectOption("none");
  await expect(page.locator("[data-routine-id]")).toHaveAttribute("data-routine-id", "beginner-legs");

  await page.getByLabel("Search routines").fill("pilates workout");
  await expect(page.locator("[data-state=query-empty]")).toContainText(
    "No published routines match those terms"
  );
});

test("combines search and filters, clears state, and restores filter history", async ({ page }) => {
  await serveCatalog(page);
  await page.goto("/");

  await page.getByLabel("Equipment").selectOption("none");
  await expect(page.getByRole("status")).toHaveText("2 routines");
  await page.getByLabel("Equipment").selectOption("dumbbell");
  await expect(page.getByRole("status")).toHaveText("1 routine");

  await page.goBack();
  await expect(page.getByLabel("Equipment")).toHaveValue("none");
  await expect(page.getByRole("status")).toHaveText("2 routines");

  await page.getByLabel("Search routines").fill("legs");
  await expect(page.getByRole("status")).toHaveText("1 routine");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByRole("status")).toHaveText("3 routines");
  await expect(page).toHaveURL("http://127.0.0.1:4173/");
});
