import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs";

import { PROJECT_PRIORITY_OPTIONS, PROJECT_STATUS_OPTIONS } from "./enums";

/**
 * URL filter state for the projects list (mirrors the Economy `nuqs` filter
 * convention). `status` is constrained to the generated `ProjectStatus`
 * values via `parseAsStringLiteral` — an unknown value in the URL parses to
 * `null` (no filter) rather than reaching the backend as a 422. `areaId` is a
 * GUID sourced from the area catalog (§1.16, replacing the old free-text
 * `area`). Both parse to `null` when absent, so the consuming component reads
 * `filters.x ?? undefined` when building the query. `tagIds` is a comma-joined
 * array (defaulting to `[]`) and AND-matched server-side — all selected tags
 * must be present (§ Phase 9).
 */
export const projectFilterParsers = {
  status: parseAsStringLiteral(PROJECT_STATUS_OPTIONS),
  priority: parseAsStringLiteral(PROJECT_PRIORITY_OPTIONS),
  areaId: parseAsString,
  tagIds: parseAsArrayOf(parseAsString).withDefault([]),
} as const;
