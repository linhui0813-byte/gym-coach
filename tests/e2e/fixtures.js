import { test as base, expect } from "@playwright/test";
import { startPreviewProcess } from "../helpers/preview-process.js";

export { expect };
export const test = base.extend({
  previewSession: [async ({}, use) => {
    const session = await startPreviewProcess();
    try { await use(session); }
    finally { await session.close(); }
  }, { scope: "worker", timeout: 120000 }],
  baseURL: [async ({ previewSession }, use) => {
    await use(previewSession.url);
  }, { option: true }],
  verifyPreview: [async ({ page, previewSession }, use) => {
    await page.goto(previewSession.url, { waitUntil: "domcontentloaded" });
    const identity = await page.evaluate(async () => {
      const response = await fetch("/__gym_preview_session.json", { cache: "no-store" });
      if (!response.ok) throw new Error("PREVIEW_SESSION_UNAVAILABLE");
      return response.json();
    });
    expect(identity).toEqual(previewSession.identity);
    await use();
  }, { auto: true }]
});
