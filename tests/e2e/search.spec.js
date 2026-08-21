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
  return { catalogVersion: 1, schemaVersion: 2, count: 3, routines: [dumbbell, legs, cardio] };
}

async function serveCatalog(page) {
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(catalog()) })
  );
}

test("restores a mixed duration query from the URL and filters remaining tokens", async ({ page }) => {
  await serveCatalog(page);

  await page.goto("/?q=20-minute+dumbbell+workout");

  await expect(page.getByLabel("Search routines")).toHaveValue("20-minute dumbbell workout");
  await expect(page.getByRole("status")).toHaveText("1 routine");
  await expect(page.locator("[data-routine-id]")).toHaveAttribute("data-routine-id", "dumbbell-workout");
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
