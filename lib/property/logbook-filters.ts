import {
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs";

import { HISTORY_ENTRY_TYPE_OPTIONS } from "./enums";

/**
 * URL filter state for the logbook list. `type` is constrained to generated
 * enum values, while `areaId` is a GUID from the area catalog (§1.16) and
 * `year` is numeric. Unknown enum values parse to null so they do not reach
 * the backend as validation errors. `tagIds` is a comma-joined array
 * (AND-matched server-side — all selected tags must be present, § Phase 9).
 */
export const logbookFilterParsers = {
  year: parseAsInteger,
  areaId: parseAsString,
  type: parseAsStringLiteral(HISTORY_ENTRY_TYPE_OPTIONS),
  tagIds: parseAsArrayOf(parseAsString).withDefault([]),
} as const;
