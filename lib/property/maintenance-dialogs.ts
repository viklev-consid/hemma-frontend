import type { ProjectStatus } from "@/api/generated";

// ---------------------------------------------------------------------------
// Occurrence action dialogs (complete / skip / snooze / promote)
// ---------------------------------------------------------------------------

export type OccurrenceDialogState = {
  completeOpen: boolean;
  skipOpen: boolean;
  promoteOpen: boolean;
  snoozeOpen: boolean;
  notes: string;
  snoozeUntil: string;
  snoozeReason: string;
  fieldErrors: Record<string, string>;
};

export const OCCURRENCE_DIALOG_INITIAL_STATE: OccurrenceDialogState = {
  completeOpen: false,
  skipOpen: false,
  promoteOpen: false,
  snoozeOpen: false,
  notes: "",
  snoozeUntil: "",
  snoozeReason: "",
  fieldErrors: {},
};

export type OccurrenceDialogAction =
  | { type: "openComplete"; open: boolean }
  | { type: "openSkip"; open: boolean }
  | { type: "openPromote"; open: boolean }
  | { type: "openSnooze"; open: boolean }
  | { type: "notes"; notes: string }
  | { type: "snoozeUntil"; snoozeUntil: string }
  | { type: "snoozeReason"; snoozeReason: string }
  | { type: "fieldErrors"; fieldErrors: Record<string, string> }
  | { type: "resetNotesAndDialogs" }
  | { type: "resetSnooze" };

export function occurrenceDialogReducer(
  state: OccurrenceDialogState,
  action: OccurrenceDialogAction,
): OccurrenceDialogState {
  switch (action.type) {
    case "openComplete":
      return { ...state, completeOpen: action.open };
    case "openSkip":
      return { ...state, skipOpen: action.open };
    case "openPromote":
      return { ...state, promoteOpen: action.open };
    case "openSnooze":
      // Opening clears any stale validation error from a previous attempt.
      return { ...state, snoozeOpen: action.open, fieldErrors: {} };
    case "notes":
      return { ...state, notes: action.notes };
    case "snoozeUntil":
      return { ...state, snoozeUntil: action.snoozeUntil };
    case "snoozeReason":
      return { ...state, snoozeReason: action.snoozeReason };
    case "fieldErrors":
      return { ...state, fieldErrors: action.fieldErrors };
    case "resetNotesAndDialogs":
      return { ...state, completeOpen: false, skipOpen: false, notes: "" };
    case "resetSnooze":
      return {
        ...state,
        snoozeOpen: false,
        snoozeUntil: "",
        snoozeReason: "",
        fieldErrors: {},
      };
  }
}

// ---------------------------------------------------------------------------
// Promote-occurrence draft form
// ---------------------------------------------------------------------------

export type PromoteDraftState = {
  name?: string;
  description: string;
  status: ProjectStatus;
  // `undefined` → fall back to the occurrence's area; `null` → explicitly no
  // area; a string → a chosen areaId.
  areaId?: string | null;
  targetStartDate?: string;
  targetEndDate: string;
  budgetEstimate: string;
  notes: string;
  localErrors: Record<string, string>;
};

export const PROMOTE_DRAFT_INITIAL_STATE: PromoteDraftState = {
  description: "",
  status: "Planning",
  targetEndDate: "",
  budgetEstimate: "",
  notes: "",
  localErrors: {},
};

export type PromoteDraftAction =
  | {
      type: "field";
      field: keyof Omit<PromoteDraftState, "localErrors" | "areaId">;
      value: string;
    }
  | { type: "areaId"; areaId: string | null }
  | { type: "status"; status: ProjectStatus }
  | { type: "localErrors"; localErrors: Record<string, string> };

export function promoteDraftReducer(
  state: PromoteDraftState,
  action: PromoteDraftAction,
): PromoteDraftState {
  switch (action.type) {
    case "field":
      return { ...state, [action.field]: action.value };
    case "areaId":
      return { ...state, areaId: action.areaId };
    case "status":
      return { ...state, status: action.status };
    case "localErrors":
      return { ...state, localErrors: action.localErrors };
  }
}
