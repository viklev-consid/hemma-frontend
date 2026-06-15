import { describe, expect, it } from "vitest";

import {
  historyEntryValuesFromEntry,
  historyEntryValuesFromSuggestion,
  historyPhotoContentUrl,
  normalizeHistorySourceFields,
  validateHistorySourceFields,
  type HistoryEntryFormValues,
} from "./logbook";

const base: HistoryEntryFormValues = {
  date: "2026-06-12",
  title: "Paint hallway",
  areaId: null,
  cost: "100",
  type: "Manual",
  sourceProjectId: "",
  sourceMaintenanceOccurrenceId: "",
};

describe("logbook helpers", () => {
  it("normalizes backend money amounts to string form values", () => {
    expect(
      historyEntryValuesFromEntry({
        historyEntryId: "history-id",
        householdId: "household-id",
        date: "2026-06-12",
        title: "Paint hallway",
        areaId: null,
        areaName: null,
        cost: { amount: 123.45 as unknown as string, currency: "SEK" },
        type: "Manual",
        sourceProjectId: null,
        sourceMaintenanceOccurrenceId: null,
        photos: [],
      }).cost,
    ).toBe("123.45");
    expect(
      historyEntryValuesFromSuggestion({
        date: "2026-06-12",
        title: "Paint hallway",
        areaId: null,
        areaName: null,
        cost: { amount: "200.00", currency: "SEK" },
        type: "Manual",
        sourceProjectId: null,
        sourceMaintenanceOccurrenceId: null,
        photoRefs: [],
      }).cost,
    ).toBe("200.00");
  });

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
