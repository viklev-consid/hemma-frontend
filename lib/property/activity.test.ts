import { describe, expect, it } from "vitest";

import {
  activityTargetHref,
  humanizeVerb,
  PROPERTY_ACTIVITY_TARGET_TYPE_LABEL_KEY,
  PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS,
} from "./activity";

describe("humanizeVerb", () => {
  it("splits dotted verbs into a sentence-case label", () => {
    expect(humanizeVerb("issue.reported")).toBe("Issue reported");
  });

  it("splits camelCase / PascalCase verbs", () => {
    expect(humanizeVerb("ProjectStatusChanged")).toBe("Project status changed");
    expect(humanizeVerb("projectCreated")).toBe("Project created");
  });

  it("splits snake_case and kebab-case verbs", () => {
    expect(humanizeVerb("maintenance_completed")).toBe("Maintenance completed");
    expect(humanizeVerb("plan-deactivated")).toBe("Plan deactivated");
  });

  it("collapses acronym runs into a single word", () => {
    expect(humanizeVerb("PDFExported")).toBe("Pdf exported");
  });

  it("returns the raw verb when it has no usable characters", () => {
    expect(humanizeVerb("...")).toBe("...");
  });

  it("handles a single bare word", () => {
    expect(humanizeVerb("created")).toBe("Created");
  });
});

describe("activityTargetHref", () => {
  const slug = "my-home";

  it("links projects and issues to their detail routes", () => {
    expect(activityTargetHref(slug, "Project", "p1")).toBe(
      "/app/h/my-home/property/projects/p1",
    );
    expect(activityTargetHref(slug, "PropertyIssue", "i1")).toBe(
      "/app/h/my-home/property/issues/i1",
    );
  });

  it("links maintenance plans and occurrences to the maintenance list", () => {
    expect(activityTargetHref(slug, "MaintenancePlan", "m1")).toBe(
      "/app/h/my-home/property/maintenance",
    );
    expect(activityTargetHref(slug, "MaintenanceOccurrence", "o1")).toBe(
      "/app/h/my-home/property/maintenance",
    );
  });

  it("links history entries to the logbook", () => {
    expect(activityTargetHref(slug, "HistoryEntry", "h1")).toBe(
      "/app/h/my-home/property/logbook",
    );
  });
});

describe("PROPERTY_ACTIVITY_TARGET_TYPE_LABEL_KEY", () => {
  it("has a label key for every target-type option", () => {
    for (const option of PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS) {
      expect(PROPERTY_ACTIVITY_TARGET_TYPE_LABEL_KEY[option]).toBeTruthy();
    }
  });
});
