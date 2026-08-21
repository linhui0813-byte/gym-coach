// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  catalogRoutines,
  loadCatalog,
  renderCatalog,
  renderCatalogState,
  validateCatalogEnvelope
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
    const envelope = { catalogVersion: 1, schemaVersion: 2, count: 2, routines: [zulu, alpha] };

    expect(catalogRoutines(validateCatalogEnvelope(envelope)).map(({ id }) => id)).toEqual([
      "alpha",
      "zulu"
    ]);
  });

  it("rejects an unsupported or internally inconsistent catalog", () => {
    expect(() => validateCatalogEnvelope({ catalogVersion: 2, schemaVersion: 2, count: 0, routines: [] })).toThrow(
      "CATALOG_INVALID: unsupported catalog version"
    );
    expect(() => validateCatalogEnvelope({ catalogVersion: 1, schemaVersion: 2, count: 1, routines: [] })).toThrow(
      "CATALOG_INVALID: count does not match routines"
    );
  });

  it("loads the real catalog contract through the fetch boundary and maps failures", async () => {
    const envelope = { catalogVersion: 1, schemaVersion: 2, count: 0, routines: [] };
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

  it("renders exact card IDs and treats catalog strings as text", () => {
    const container = document.createElement("section");
    const malicious = published({ id: "literal-markup", title: '<img src=x onerror="alert(1)">' });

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

  it.each([
    ["loading", "Loading routines…"],
    ["data-error", "Routine data could not be loaded."],
    ["unexpected-error", "Something unexpected happened."],
    ["empty", "No routines match your search."]
  ])("renders a distinct %s state", (state, expected) => {
    const container = document.createElement("section");

    renderCatalogState(container, state);

    expect(container.textContent).toBe(expected);
    expect(container.dataset.state).toBe(state);
  });
});
