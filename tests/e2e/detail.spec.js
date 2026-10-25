import { expect, test } from "./fixtures.js";
import { resolve } from "node:path";
import { routineFixture } from "../helpers/routine-fixtures.js";

const APPROVED_IMAGE_FIXTURE = resolve(
  "content/exercise-media-assets/nick-walker-chest-biceps-6ex43ugbqx4/1-1.png"
);

async function serve(page, routines) {
  await page.route("**/data/catalog.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ catalogVersion: 4, schemaVersion: 3, count: routines.length, routines })
    })
  );
}

test("completes the reviewed cue and source-demonstration journey", async ({ context, page }) => {
  const routine = routineFixture({ status: "published", id: "safe-routine", title: "Safe Dumbbell Routine" });
  const reviewedExercise = routine.blocks[0].exercises[0];
  reviewedExercise.notes =
    "Stand tall with the dumbbell at your chest, then sit your hips down and back.";
  reviewedExercise.evidence.startSeconds = 83;
  routine.blocks[0].exercises.push({
    ...structuredClone(reviewedExercise),
    order: 2,
    name: "Source-only finisher",
    notes: null,
    evidence: null
  });
  await context.route("https://www.youtube.com/watch?**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Fixture YouTube page</title>" })
  );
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
  await expect(page.locator("#routine-detail").getByText("Stand tall with the dumbbell at your chest, then sit your hips down and back.")).toBeVisible();

  const demonstration = page.getByRole("link", { name: "Watch demonstration at 1:23" });
  await expect(demonstration).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=83s"
  );
  await expect(demonstration).toHaveAttribute("target", "_blank");
  await expect(demonstration).toHaveAttribute("rel", "noopener noreferrer");
  const [demonstrationPage] = await Promise.all([
    context.waitForEvent("page"),
    demonstration.click()
  ]);
  await demonstrationPage.waitForLoadState("domcontentloaded");
  await expect(demonstrationPage).toHaveURL("https://www.youtube.com/watch?v=a1B2c3D4e5F&t=83s");
  await demonstrationPage.close();

  const original = page.getByRole("link", { name: "Open original video" });
  await expect(original).toHaveAttribute("href", "https://www.youtube.com/watch?v=a1B2c3D4e5F");
  await expect(original).toHaveAttribute("rel", "noopener noreferrer");

  const exerciseWithoutEvidence = page.locator('[data-exercise="2"]');
  await expect(exerciseWithoutEvidence).toBeVisible();
  await expect(exerciseWithoutEvidence.getByRole("link")).toHaveCount(0);
  await expect(exerciseWithoutEvidence.locator(".exercise__notes-label")).toHaveCount(0);
  await expect(exerciseWithoutEvidence.locator(".exercise__notes-cue")).toHaveCount(0);
  await expect(exerciseWithoutEvidence).not.toContainText("Watch demonstration");
  await expect(exerciseWithoutEvidence).not.toContainText("How to move");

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
  await expect(page.locator("#routine-detail img")).toHaveCount(0);
  await expect(page.locator("img[onerror], img[src='x']")).toHaveCount(0);
  await expect(page.getByText(/Embedding is disabled/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Open original video" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=a1B2c3D4e5F"
  );
});

test("shows an approved exercise image and keeps the exercise usable when it fails", async ({ page }) => {
  const routine = routineFixture({ status: "published", id: "safe-routine" });
  routine.blocks[0].exercises[0].demonstrationImage = {
    src: "/media/exercises/safe-routine/1-1.png",
    alt: "Exercise demonstration: Goblet squat"
  };
  await page.route("**/media/exercises/safe-routine/1-1.png", (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "missing" })
  );
  await serve(page, [routine]);
  await page.goto("/?routine=safe-routine");

  const exercise = page.locator('[data-exercise="1"]');
  await expect(exercise.locator(".exercise__image")).toHaveCount(0);
  await expect(exercise.getByRole("heading", { name: "Goblet squat" })).toBeVisible();
  await expect(exercise.getByRole("link", { name: "Watch demonstration at 0:10" })).toBeVisible();
});

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 }
]) {
  test(`enlarges an approved exercise image within the ${viewport.name} viewport`, async ({ page }) => {
    const routine = routineFixture({ status: "published", id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    await page.route("**/media/exercises/safe-routine/1-1.png", (route) =>
      route.fulfill({ path: APPROVED_IMAGE_FIXTURE, contentType: "image/png" })
    );
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await serve(page, [routine]);
    await page.goto("/?routine=safe-routine");

    const trigger = page.getByRole("button", { name: "Enlarge image for Goblet squat" });
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "Goblet squat" });
    const enlargedImage = dialog.locator(".exercise-lightbox__image");
    await expect(dialog).toBeVisible();
    await expect(enlargedImage).toHaveAttribute(
      "src",
      "/media/exercises/safe-routine/1-1.png"
    );
    const imageBox = await enlargedImage.boundingBox();
    expect(imageBox).not.toBeNull();
    expect(imageBox.x).toBeGreaterThanOrEqual(0);
    expect(imageBox.y).toBeGreaterThanOrEqual(0);
    expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(viewport.width);
    expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(viewport.height);

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });
}
