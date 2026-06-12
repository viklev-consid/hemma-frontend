import { parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";

import { HISTORY_ENTRY_TYPE_OPTIONS } from "./enums";

/**
 * URL filter state for the logbook list. `type` is constrained to generated
 * enum values, while `area` is free text and `year` is numeric. Unknown enum
 * values parse to null so they do not reach the backend as validation errors.
 */
export const logbookFilterParsers = {
  year: parseAsInteger,
  area: parseAsString,
  type: parseAsStringLiteral(HISTORY_ENTRY_TYPE_OPTIONS),
} as const;
