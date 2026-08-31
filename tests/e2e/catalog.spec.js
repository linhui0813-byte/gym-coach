import { expect, test } from "@playwright/test";
import { routineFixture } from "../helpers/routine-fixtures.js";

test("loads and opens the real published catalog", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  const catalogResponse = await page.request.get(
    new URL("/data/catalog.json", page.url()).href
  );
  expect(catalogResponse.ok()).toBe(true);
  const catalog = await catalogResponse.json();
  expect(catalog.routines).toHaveLength(catalog.count);
  await expect(page.getByRole("status")).toHaveText(`${catalog.count} routines`);
  await expect(page.locator("[data-routine-id]")).toHaveCount(catalog.count);
  await page.getByRole("button", {
    name: "View Full Chest Workout with Ramon Dino & Matt Greggo | 6.5 Weeks Out"
  }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Full Chest Workout with Ramon Dino & Matt Greggo | 6.5 Weeks Out"
  );
  await expect(page.locator("[data-exercise]")).toHaveCount(8);
  const fullChestExerciseImages = page.locator(".exercise__image");
  await expect(fullChestExerciseImages).toHaveCount(8);
  expect(await fullChestExerciseImages.evaluateAll((images) => images.map((image) =>
    new URL(image.src).pathname
  ))).toEqual([
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-1.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-2.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-3.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-4.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-5.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-6.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-7.png",
    "/media/exercises/full-chest-workout-ramon-dino-matt-greggo-2uly1tj1w7k/1-8.png"
  ]);
  await expect(page.getByRole("link", { name: /^Watch demonstration at/ })).toHaveCount(8);

  await page.getByRole("button", { name: "Back to catalog" }).click();
  await page.getByRole("button", { name: "View Stop Overcomplicating Bodybuilding | Chest & Bicep | Nick Walker" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Stop Overcomplicating Bodybuilding | Chest & Bicep | Nick Walker"
  );
  await expect(page.locator("[data-exercise]")).toHaveCount(6);
  await expect(page.locator("[data-exercise] h4")).toHaveText([
    "Seated plate-loaded chest fly",
    "Plate-loaded incline chest press",
    "Seated plate-loaded chest press with neutral grip",
    "Plate-loaded standing lateral raise",
    "Standing low-cable curl",
    "Seated leg extension"
  ]);
  const newRoutineExerciseImages = page.locator(".exercise__image");
  await expect(newRoutineExerciseImages).toHaveCount(6);
  expect(await newRoutineExerciseImages.evaluateAll((images) => images.map((image) => ({
    src: new URL(image.src).pathname,
    alt: image.alt
  })))).toEqual([
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-1.png", alt: "Exercise demonstration: Seated plate-loaded chest fly" },
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-2.png", alt: "Exercise demonstration: Plate-loaded incline chest press" },
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-3.png", alt: "Exercise demonstration: Seated plate-loaded chest press with neutral grip" },
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-4.png", alt: "Exercise demonstration: Plate-loaded standing lateral raise" },
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-5.png", alt: "Exercise demonstration: Standing low-cable curl" },
    { src: "/media/exercises/nick-walker-chest-biceps-6ex43ugbqx4/1-6.png", alt: "Exercise demonstration: Seated leg extension" }
  ]);
  await expect(page.getByRole("link", { name: /^Watch demonstration at/ })).toHaveCount(6);
  await expect(page.locator(".detail-overview")).not.toContainText("55 min");

  await page.getByRole("button", { name: "Back to catalog" }).click();
  await page.getByRole("button", { name: "View My Biggest Battle is Against Myself | Big Back Day" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "My Biggest Battle is Against Myself | Big Back Day"
  );
  const armCurl = page.locator('[data-exercise="6"]');
  await expect(armCurl.getByRole("heading", { level: 4, name: "Arm curl" })).toBeVisible();
  await expect(armCurl.locator(".exercise__prescription")).toHaveCount(0);
  const exerciseImages = page.locator(".exercise__image");
  await expect(exerciseImages).toHaveCount(6);
  expect(await exerciseImages.evaluateAll((images) => images.map((image) => ({
    src: new URL(image.src).pathname,
    alt: image.alt
  })))).toEqual([
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-1.png", alt: "Exercise demonstration: Plate-loaded unilateral lat pulldown" },
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-2.png", alt: "Exercise demonstration: Plate-loaded high row" },
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-3.png", alt: "Exercise demonstration: Seated low cable row" },
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-4.png", alt: "Exercise demonstration: Plate-loaded chest-supported row" },
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-5.png", alt: "Exercise demonstration: 45-degree back extension" },
    { src: "/media/exercises/my-biggest-battle-big-back-day/1-6.png", alt: "Exercise demonstration: Arm curl" }
  ]);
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
      body: JSON.stringify({ catalogVersion: 4, schemaVersion: 3, count: 2, routines: [zulu, alpha] })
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
