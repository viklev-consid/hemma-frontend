import type {
  HistoryEntryRequest,
  HistoryEntryResponse,
  HistoryEntryType,
  SuggestedHistoryEntryResponse,
} from "@/api/generated";

export type HistoryEntryFormValues = {
  date: string;
  title: string;
  areaId: string | null;
  cost: string;
  type: HistoryEntryType;
  sourceProjectId: string;
  sourceMaintenanceOccurrenceId: string;
};

export type HistoryEntryFormMode = "create" | "edit";

export const EMPTY_HISTORY_ENTRY_VALUES: HistoryEntryFormValues = {
  date: "",
  title: "",
  areaId: null,
  cost: "",
  type: "Manual",
  sourceProjectId: "",
  sourceMaintenanceOccurrenceId: "",
};

function moneyAmountInput(value: number | string | undefined): string {
  return value == null ? "" : String(value);
}

export function historyEntryValuesFromSuggestion(
  suggestion: SuggestedHistoryEntryResponse,
): HistoryEntryFormValues {
  return {
    date: suggestion.date,
    title: suggestion.title,
    areaId: suggestion.areaId ?? null,
    cost: moneyAmountInput(suggestion.cost?.amount),
    type: suggestion.type,
    sourceProjectId: suggestion.sourceProjectId ?? "",
    sourceMaintenanceOccurrenceId:
      suggestion.sourceMaintenanceOccurrenceId ?? "",
  };
}

export function historyEntryValuesFromEntry(
  entry: HistoryEntryResponse,
): HistoryEntryFormValues {
  return {
    date: entry.date,
    title: entry.title,
    areaId: entry.areaId ?? null,
    cost: moneyAmountInput(entry.cost?.amount),
    type: entry.type,
    sourceProjectId: entry.sourceProjectId ?? "",
    sourceMaintenanceOccurrenceId: entry.sourceMaintenanceOccurrenceId ?? "",
  };
}

export function normalizeHistorySourceFields(
  values: HistoryEntryFormValues,
): Pick<
  HistoryEntryRequest,
  "sourceProjectId" | "sourceMaintenanceOccurrenceId"
> {
  if (values.type === "Manual") {
    return { sourceProjectId: null, sourceMaintenanceOccurrenceId: null };
  }
  if (values.type === "Project") {
    return {
      sourceProjectId: values.sourceProjectId.trim() || null,
      sourceMaintenanceOccurrenceId: null,
    };
  }
  return {
    sourceProjectId: null,
    sourceMaintenanceOccurrenceId:
      values.sourceMaintenanceOccurrenceId.trim() || null,
  };
}

export function validateHistorySourceFields(
  values: HistoryEntryFormValues,
): Partial<Record<keyof HistoryEntryFormValues, string>> {
  if (values.type === "Manual") return {};
  if (values.type === "Project" && !values.sourceProjectId.trim()) {
    return { sourceProjectId: "required" };
  }
  if (
    values.type === "Maintenance" &&
    !values.sourceMaintenanceOccurrenceId.trim()
  ) {
    return { sourceMaintenanceOccurrenceId: "required" };
  }
  return {};
}

export function historyPhotoContentUrl({
  historyEntryId,
  blobKey,
  householdId,
}: {
  historyEntryId: string;
  blobKey: string;
  householdId: string;
}) {
  const path = `/api/proxy/v1/property/history/${encodeURIComponent(
    historyEntryId,
  )}/photos/${encodeURIComponent(blobKey)}/content`;
  return `${path}?householdId=${encodeURIComponent(householdId)}`;
}
