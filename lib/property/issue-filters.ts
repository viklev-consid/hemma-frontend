import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs";

import {
  PROPERTY_ISSUE_SEVERITY_OPTIONS,
  PROPERTY_ISSUE_STATUS_OPTIONS,
} from "./enums";

/**
 * URL filter state for the issues list (mirrors the projects `nuqs` filter
 * convention, §Phase 10). `status` / `severity` are constrained to the
 * generated `PropertyIssueStatus` / `PropertyIssueSeverity` values via
 * `parseAsStringLiteral` — an unknown value in the URL parses to `null` (no
 * filter) rather than reaching the backend as a 422. `areaId` is a GUID sourced
 * from the area catalog (§1.16). All parse to `null` when absent, so the
 * consuming component reads `filters.x ?? undefined` when building the query.
 * `tagIds` is a comma-joined array (defaulting to `[]`) and AND-matched
 * server-side — all selected tags must be present (§Phase 9).
 */
export const issueFilterParsers = {
  status: parseAsStringLiteral(PROPERTY_ISSUE_STATUS_OPTIONS),
  severity: parseAsStringLiteral(PROPERTY_ISSUE_SEVERITY_OPTIONS),
  areaId: parseAsString,
  tagIds: parseAsArrayOf(parseAsString).withDefault([]),
} as const;
