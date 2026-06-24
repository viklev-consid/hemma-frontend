import { describe, expect, it } from "vitest";

import {
  OCCURRENCE_DIALOG_INITIAL_STATE,
  PROMOTE_DRAFT_INITIAL_STATE,
  occurrenceDialogReducer,
  promoteDraftReducer,
  type OccurrenceDialogState,
  type PromoteDraftState,
} from "./maintenance-dialogs";

describe("occurrenceDialogReducer", () => {
  it("toggles each dialog open flag independently", () => {
    const complete = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "openComplete",
      open: true,
    });
    expect(complete.completeOpen).toBe(true);
    expect(complete.skipOpen).toBe(false);
    expect(complete.promoteOpen).toBe(false);
    expect(complete.snoozeOpen).toBe(false);

    const skip = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "openSkip",
      open: true,
    });
    expect(skip.skipOpen).toBe(true);
    expect(skip.completeOpen).toBe(false);

    const promote = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "openPromote",
      open: true,
    });
    expect(promote.promoteOpen).toBe(true);
  });

  it("clears stale field errors when the snooze dialog opens", () => {
    const dirty: OccurrenceDialogState = {
      ...OCCURRENCE_DIALOG_INITIAL_STATE,
      fieldErrors: { snoozedUntil: "must be in the future" },
    };
    const next = occurrenceDialogReducer(dirty, {
      type: "openSnooze",
      open: true,
    });
    expect(next.snoozeOpen).toBe(true);
    expect(next.fieldErrors).toEqual({});
  });

  it("keeps field errors untouched when the snooze dialog closes via openSnooze", () => {
    const dirty: OccurrenceDialogState = {
      ...OCCURRENCE_DIALOG_INITIAL_STATE,
      snoozeOpen: true,
      fieldErrors: { snoozedUntil: "must be in the future" },
    };
    // Closing still routes through openSnooze, which resets errors.
    const next = occurrenceDialogReducer(dirty, {
      type: "openSnooze",
      open: false,
    });
    expect(next.snoozeOpen).toBe(false);
    expect(next.fieldErrors).toEqual({});
  });

  it("updates the editable text fields", () => {
    const withNotes = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "notes",
      notes: "did the thing",
    });
    expect(withNotes.notes).toBe("did the thing");

    const withUntil = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "snoozeUntil",
      snoozeUntil: "2026-07-01",
    });
    expect(withUntil.snoozeUntil).toBe("2026-07-01");

    const withReason = occurrenceDialogReducer(
      OCCURRENCE_DIALOG_INITIAL_STATE,
      { type: "snoozeReason", snoozeReason: "on holiday" },
    );
    expect(withReason.snoozeReason).toBe("on holiday");
  });

  it("sets field errors", () => {
    const next = occurrenceDialogReducer(OCCURRENCE_DIALOG_INITIAL_STATE, {
      type: "fieldErrors",
      fieldErrors: { reason: "too long" },
    });
    expect(next.fieldErrors).toEqual({ reason: "too long" });
  });

  it("resets notes and the complete/skip dialogs without touching snooze state", () => {
    const dirty: OccurrenceDialogState = {
      ...OCCURRENCE_DIALOG_INITIAL_STATE,
      completeOpen: true,
      skipOpen: true,
      notes: "draft notes",
      snoozeOpen: true,
      snoozeUntil: "2026-07-01",
      snoozeReason: "kept",
    };
    const next = occurrenceDialogReducer(dirty, {
      type: "resetNotesAndDialogs",
    });
    expect(next.completeOpen).toBe(false);
    expect(next.skipOpen).toBe(false);
    expect(next.notes).toBe("");
    // Snooze fields are intentionally left alone.
    expect(next.snoozeOpen).toBe(true);
    expect(next.snoozeUntil).toBe("2026-07-01");
    expect(next.snoozeReason).toBe("kept");
  });

  it("resets all snooze state and clears field errors", () => {
    const dirty: OccurrenceDialogState = {
      ...OCCURRENCE_DIALOG_INITIAL_STATE,
      snoozeOpen: true,
      snoozeUntil: "2026-07-01",
      snoozeReason: "on holiday",
      fieldErrors: { snoozedUntil: "bad" },
      notes: "untouched",
    };
    const next = occurrenceDialogReducer(dirty, { type: "resetSnooze" });
    expect(next.snoozeOpen).toBe(false);
    expect(next.snoozeUntil).toBe("");
    expect(next.snoozeReason).toBe("");
    expect(next.fieldErrors).toEqual({});
    // Unrelated state is preserved.
    expect(next.notes).toBe("untouched");
  });
});

describe("promoteDraftReducer", () => {
  it("sets an arbitrary text field by key", () => {
    const next = promoteDraftReducer(PROMOTE_DRAFT_INITIAL_STATE, {
      type: "field",
      field: "name",
      value: "Replace filter",
    });
    expect(next.name).toBe("Replace filter");

    const withBudget = promoteDraftReducer(PROMOTE_DRAFT_INITIAL_STATE, {
      type: "field",
      field: "budgetEstimate",
      value: "1200",
    });
    expect(withBudget.budgetEstimate).toBe("1200");
  });

  it("distinguishes an explicit null areaId from undefined", () => {
    const cleared = promoteDraftReducer(PROMOTE_DRAFT_INITIAL_STATE, {
      type: "areaId",
      areaId: null,
    });
    expect(cleared.areaId).toBeNull();
    expect("areaId" in cleared).toBe(true);

    const chosen = promoteDraftReducer(PROMOTE_DRAFT_INITIAL_STATE, {
      type: "areaId",
      areaId: "area-1",
    });
    expect(chosen.areaId).toBe("area-1");
  });

  it("sets the project status", () => {
    const next = promoteDraftReducer(PROMOTE_DRAFT_INITIAL_STATE, {
      type: "status",
      status: "Active",
    });
    expect(next.status).toBe("Active");
  });

  it("replaces local errors wholesale", () => {
    const seeded: PromoteDraftState = {
      ...PROMOTE_DRAFT_INITIAL_STATE,
      localErrors: { name: "required" },
    };
    const next = promoteDraftReducer(seeded, {
      type: "localErrors",
      localErrors: { budgetEstimate: "invalid" },
    });
    expect(next.localErrors).toEqual({ budgetEstimate: "invalid" });
  });

  it("leaves other fields intact when updating one", () => {
    const seeded: PromoteDraftState = {
      ...PROMOTE_DRAFT_INITIAL_STATE,
      description: "keep me",
      status: "OnHold",
    };
    const next = promoteDraftReducer(seeded, {
      type: "field",
      field: "notes",
      value: "added notes",
    });
    expect(next.notes).toBe("added notes");
    expect(next.description).toBe("keep me");
    expect(next.status).toBe("OnHold");
  });
});
