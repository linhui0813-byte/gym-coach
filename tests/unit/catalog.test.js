// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  catalogRoutines,
  loadCatalog,
  renderCatalog,
  renderCatalogState,
  validateCatalogEnvelope,
  youtubeThumbnailUrl
} from "../../src/catalog.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

function published(overrides) {
  return routineFixture({ status: "published", ...overrides });
}

describe("catalog", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("validates the catalog envelope and returns stable alphabetical routines", () => {
    const zulu = published({ id: "zulu", title: "Zulu routine" });
    const alpha = published({ id: "alpha", title: "Alpha routine" });
    const envelope = { catalogVersion: 3, schemaVersion: 2, count: 2, routines: [zulu, alpha] };

    expect(catalogRoutines(validateCatalogEnvelope(envelope)).map(({ id }) => id)).toEqual([
      "alpha",
      "zulu"
    ]);
  });

  it("rejects an unsupported or internally inconsistent catalog", () => {
    expect(() => validateCatalogEnvelope({ catalogVersion: 1, schemaVersion: 2, count: 0, routines: [] })).toThrow(
      "CATALOG_INVALID: unsupported catalog version"
    );
    expect(() => validateCatalogEnvelope({ catalogVersion: 3, schemaVersion: 2, count: 1, routines: [] })).toThrow(
      "CATALOG_INVALID: count does not match routines"
    );
  });

  it("accepts one generated exercise image bound to its routine and exercise", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const envelope = { catalogVersion: 3, schemaVersion: 2, count: 1, routines: [routine] };

    expect(validateCatalogEnvelope(envelope)).toBe(envelope);
  });

  it.each([
    ["remote source", { src: "https://evil.example/1.png", alt: "Exercise demonstration: Goblet squat" }],
    ["traversal source", { src: "/media/exercises/safe-routine/../evil.png", alt: "Exercise demonstration: Goblet squat" }],
    ["another routine", { src: "/media/exercises/other-routine/1-1.png", alt: "Exercise demonstration: Goblet squat" }],
    ["another exercise", { src: "/media/exercises/safe-routine/1-2.png", alt: "Exercise demonstration: Goblet squat" }],
    ["SVG source", { src: "/media/exercises/safe-routine/1-1.svg", alt: "Exercise demonstration: Goblet squat" }],
    ["wrong alt", { src: "/media/exercises/safe-routine/1-1.png", alt: "Goblet squat" }],
    ["legacy timestamp", { src: "/media/exercises/safe-routine/1-1.png", alt: "Exercise demonstration: Goblet squat", capturedAtSeconds: 20 }],
    ["extra metadata", { src: "/media/exercises/safe-routine/1-1.png", alt: "Exercise demonstration: Goblet squat", credit: "unexpected" }]
  ])("rejects unsafe or malformed exercise image metadata: %s", (_case, demonstrationImage) => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = demonstrationImage;

    expect(() => validateCatalogEnvelope({
      catalogVersion: 3,
      schemaVersion: 2,
      count: 1,
      routines: [routine]
    })).toThrow("CATALOG_INVALID: routine safe-routine exercise 1-1 has invalid demonstration image");
  });

  it("loads the real catalog contract through the fetch boundary and maps failures", async () => {
    const envelope = { catalogVersion: 3, schemaVersion: 2, count: 0, routines: [] };
    const successfulFetch = async () => ({ ok: true, json: async () => envelope });
    const failedFetch = async () => ({ ok: false, status: 503 });
    const invalidJsonFetch = async () => ({ ok: true, json: async () => { throw new Error("bad JSON"); } });

    await expect(loadCatalog(successfulFetch)).resolves.toEqual(envelope);
    await expect(loadCatalog(failedFetch)).rejects.toThrow("CATALOG_FETCH_FAILED: HTTP 503");
    await expect(loadCatalog(invalidJsonFetch)).rejects.toThrow("CATALOG_INVALID: response is not JSON");
    await expect(loadCatalog(async () => { throw new Error("offline"); })).rejects.toThrow(
      "CATALOG_FETCH_FAILED: offline"
    );
  });

  it.each([
    ["project deployment", "/gym-coach/", "/gym-coach/data/catalog.json"],
    ["root development", "/", "/data/catalog.json"]
  ])("loads the catalog from the %s base path", async (_case, baseUrl, expectedUrl) => {
    const envelope = { catalogVersion: 3, schemaVersion: 2, count: 0, routines: [] };
    const requestedUrls = [];

    const result = await loadCatalog(async (url) => {
      requestedUrls.push(url);
      return { ok: true, json: async () => envelope };
    }, { baseUrl });

    expect(result).toBe(envelope);
    expect(requestedUrls).toEqual([expectedUrl]);
  });

  it("renders exact card IDs and treats catalog strings as text", () => {
    const container = document.createElement("section");
    const malicious = published({ id: "literal-markup", title: '<img src=x onerror="alert(1)">' });
    malicious.source.videoId = "../unsafe-id";

    renderCatalog(container, [malicious]);

    expect([...container.querySelectorAll("article")].map(({ dataset }) => dataset.routineId)).toEqual([
      "literal-markup"
    ]);
    expect(container.querySelector("h3").textContent).toBe('<img src=x onerror="alert(1)">');
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-open-routine]").getAttribute("data-open-routine")).toBe(
      "literal-markup"
    );
  });

  it("constructs only the exact allowlisted YouTube thumbnail URL", () => {
    expect(youtubeThumbnailUrl("a1B2c3D4e5F")).toBe(
      "https://i.ytimg.com/vi/a1B2c3D4e5F/maxresdefault.jpg"
    );
    expect(youtubeThumbnailUrl("a1B2c3D4e5F", "mqdefault")).toBe(
      "https://i.ytimg.com/vi/a1B2c3D4e5F/mqdefault.jpg"
    );
    expect(youtubeThumbnailUrl("bad/id")).toBeNull();
    expect(youtubeThumbnailUrl("abcdefghij")).toBeNull();
    expect(youtubeThumbnailUrl("<script>x")).toBeNull();
    expect(youtubeThumbnailUrl("a1B2c3D4e5F", "../../evil")).toBeNull();
    expect(youtubeThumbnailUrl(null)).toBeNull();
  });

  it("renders a lazy no-referrer source cover and keeps the complete card body", () => {
    const container = document.createElement("section");

    renderCatalog(container, [published({ id: "cover-card" })]);

    const cover = container.querySelector(".routine-card__cover");
    expect(cover.getAttribute("src")).toBe(
      "https://i.ytimg.com/vi/a1B2c3D4e5F/maxresdefault.jpg"
    );
    expect(cover.getAttribute("alt")).toBe("Video cover: Fixture source video");
    expect(cover.getAttribute("loading")).toBe("lazy");
    expect(cover.getAttribute("decoding")).toBe("async");
    expect(cover.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(cover.getAttribute("width")).toBe("1280");
    expect(cover.getAttribute("height")).toBe("720");
    expect(container.querySelector(".routine-card").classList).toContain("routine-card--with-cover");
    expect(container.querySelector(".routine-card__body").textContent).toContain("circuit routine");
    expect(container.querySelector("[data-open-routine=cover-card]")).not.toBeNull();
  });

  it("falls back once to the medium cover, then to the usable text card", () => {
    const container = document.createElement("section");

    renderCatalog(container, [published({ id: "fallback-card" })]);
    const cover = container.querySelector(".routine-card__cover");
    cover.dispatchEvent(new Event("error"));

    expect(container.querySelector(".routine-card__cover")).toBe(cover);
    expect(cover.getAttribute("src")).toBe(
      "https://i.ytimg.com/vi/a1B2c3D4e5F/mqdefault.jpg"
    );
    expect(cover.getAttribute("width")).toBe("320");
    expect(cover.getAttribute("height")).toBe("180");
    expect(container.querySelector(".routine-card").classList).toContain("routine-card--with-cover");

    cover.dispatchEvent(new Event("error"));

    expect(container.querySelector(".routine-card__cover")).toBeNull();
    expect(container.querySelector(".routine-card").classList).not.toContain("routine-card--with-cover");
    expect(container.querySelector(".routine-card__title").textContent).toBe("circuit routine");
    expect(container.querySelector(".routine-card__meta").textContent).toContain("Equipment: dumbbell");
    expect(container.querySelector("[data-open-routine=fallback-card]").textContent).toBe("View routine");
  });

  it("does not present edited video length as routine duration", () => {
    const container = document.createElement("section");

    renderCatalog(container, [published({ durationMinutes: 20 })]);

    expect(container.textContent).not.toContain("Duration");
    expect(container.textContent).not.toContain("20 min");
  });

  it.each([
    ["loading", "Loading routines…"],
    ["data-error", "Routine data could not be loaded."],
    ["unexpected-error", "Something unexpected happened."],
    ["empty", "No routines match your search."],
    ["query-empty", "No published routines match those terms. Try a goal, muscle, equipment, or exercise."],
    ["filter-empty", "No published routines match all selected filters. Change or clear a filter."]
  ])("renders a distinct %s state", (state, expected) => {
    const container = document.createElement("section");

    renderCatalogState(container, state);

    expect(container.textContent).toBe(expected);
    expect(container.dataset.state).toBe(state);
  });
});
