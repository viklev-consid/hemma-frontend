export const TITLE_MAX = 160;
export const DESCRIPTION_MAX = 2000;
export const NOTES_MAX = 2000;

// Fields the promote/snooze dialogs actually render an inline <FieldError> for.
// A backend validation error keyed to anything else (e.g. the hardcoded
// `priority`, or `householdId`) would otherwise be mapped but never shown —
// `partitionFieldErrors` surfaces those via a toast instead of swallowing them.
export const PROMOTE_VISIBLE_FIELDS = [
  "name",
  "status",
  "areaId",
  "description",
  "targetStartDate",
  "targetEndDate",
  "budgetEstimate",
  "notes",
] as const;
export const SNOOZE_VISIBLE_FIELDS = ["snoozedUntil", "reason"] as const;
