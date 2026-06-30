import { describe, expect, it } from "vitest";

import { maintenanceFilterParsers } from "./maintenance-filters";

describe("maintenanceFilterParsers", () => {
  it("defaults tagIds to an empty array", () => {
    expect(maintenanceFilterParsers.tagIds.defaultValue).toEqual([]);
  });

  it("splits comma-separated tag ids", () => {
    expect(maintenanceFilterParsers.tagIds.parse("a,b,c")).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("parses a single tag id into a one-element array", () => {
    expect(maintenanceFilterParsers.tagIds.parse("only")).toEqual(["only"]);
  });
});
