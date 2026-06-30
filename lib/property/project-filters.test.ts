import { describe, expect, it } from "vitest";

import { PROJECT_PRIORITY_OPTIONS, PROJECT_STATUS_OPTIONS } from "./enums";
import { projectFilterParsers } from "./project-filters";

describe("projectFilterParsers", () => {
  it("parses every known status and rejects unknown values to null", () => {
    for (const status of PROJECT_STATUS_OPTIONS) {
      expect(projectFilterParsers.status.parse(status)).toBe(status);
    }
    expect(projectFilterParsers.status.parse("NotAStatus")).toBeNull();
  });

  it("parses every known priority and rejects unknown values to null", () => {
    for (const priority of PROJECT_PRIORITY_OPTIONS) {
      expect(projectFilterParsers.priority.parse(priority)).toBe(priority);
    }
    expect(projectFilterParsers.priority.parse("Urgent")).toBeNull();
  });

  it("parses areaId as a plain string", () => {
    expect(projectFilterParsers.areaId.parse("area-123")).toBe("area-123");
  });

  it("defaults tagIds to an empty array and splits comma-separated ids", () => {
    expect(projectFilterParsers.tagIds.defaultValue).toEqual([]);
    expect(projectFilterParsers.tagIds.parse("a,b")).toEqual(["a", "b"]);
  });
});
