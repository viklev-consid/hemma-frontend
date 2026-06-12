import { describe, expect, it } from "vitest";

import {
  historyPhotoContentUrl,
  normalizeHistorySourceFields,
  validateHistorySourceFields,
  type HistoryEntryFormValues,
} from "./logbook";

const base: HistoryEntryFormValues = {
  date: "2026-06-12",
  title: "Paint hallway",
  area: "Hallway",
  cost: "100",
  type: "Manual",
  sourceProjectId: "",
  sourceMaintenanceOccurrenceId: "",
};

describe("logbook helpers", () => {
  it("clears source ids for manual entries", () => {
    expect(
      normalizeHistorySourceFields({
        ...base,
        sourceProjectId: "project-id",
        sourceMaintenanceOccurrenceId: "occurrence-id",
      }),
    ).toEqual({
      sourceProjectId: null,
      sourceMaintenanceOccurrenceId: null,
    });
  });

  it("keeps only the project source for project entries", () => {
    expect(
      normalizeHistorySourceFields({
        ...base,
        type: "Project",
        sourceProjectId: " project-id ",
        sourceMaintenanceOccurrenceId: "occurrence-id",
      }),
    ).toEqual({
      sourceProjectId: "project-id",
      sourceMaintenanceOccurrenceId: null,
    });
  });

  it("requires the matching source id for sourced entries", () => {
    expect(validateHistorySourceFields({ ...base, type: "Project" })).toEqual({
      sourceProjectId: "required",
    });
    expect(
      validateHistorySourceFields({ ...base, type: "Maintenance" }),
    ).toEqual({
      sourceMaintenanceOccurrenceId: "required",
    });
  });

  it("builds proxy URLs for history photo content", () => {
    expect(
      historyPhotoContentUrl({
        historyEntryId: "history/id",
        blobKey: "folder/photo 1.png",
        householdId: "household/id",
      }),
    ).toBe(
      "/api/proxy/v1/property/history/history%2Fid/photos/folder%2Fphoto%201.png/content?householdId=household%2Fid",
    );
  });
});
