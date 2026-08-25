import { expect, test } from "@playwright/test";

test("serves a semantic application shell with a restrictive CSP", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Gym Coach/i);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("link", { name: "Gym Coach" })).toHaveAttribute("href", "./");

  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-src https://www.youtube.com");
  expect(csp.split("; ").find((directive) => directive.startsWith("img-src"))).toBe(
    "img-src 'self' data: https://i.ytimg.com"
  );
  expect(csp).not.toContain("unsafe-inline");
  expect(csp).not.toContain("*.ytimg.com");
});
