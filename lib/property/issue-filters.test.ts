import { describe, expect, it } from "vitest";

import {
  PROPERTY_ISSUE_SEVERITY_OPTIONS,
  PROPERTY_ISSUE_STATUS_OPTIONS,
} from "./enums";
import { issueFilterParsers } from "./issue-filters";

describe("issueFilterParsers", () => {
  it("parses every known status and rejects unknown values to null", () => {
    for (const status of PROPERTY_ISSUE_STATUS_OPTIONS) {
      expect(issueFilterParsers.status.parse(status)).toBe(status);
    }
    expect(issueFilterParsers.status.parse("NotAStatus")).toBeNull();
    expect(issueFilterParsers.status.parse("")).toBeNull();
  });

  it("parses every known severity and rejects unknown values to null", () => {
    for (const severity of PROPERTY_ISSUE_SEVERITY_OPTIONS) {
      expect(issueFilterParsers.severity.parse(severity)).toBe(severity);
    }
    expect(issueFilterParsers.severity.parse("Nope")).toBeNull();
  });

  it("parses areaId as a plain string", () => {
    expect(issueFilterParsers.areaId.parse("area-123")).toBe("area-123");
  });

  it("defaults tagIds to an empty array and splits comma-separated ids", () => {
    expect(issueFilterParsers.tagIds.defaultValue).toEqual([]);
    expect(issueFilterParsers.tagIds.parse("a,b,c")).toEqual(["a", "b", "c"]);
  });
});
