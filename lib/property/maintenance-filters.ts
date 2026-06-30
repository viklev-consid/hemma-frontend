import { parseAsArrayOf, parseAsString } from "nuqs";

/**
 * URL filter state for the maintenance plans list. `tagIds` is a comma-joined
 * array (defaulting to `[]`) and AND-matched server-side — all selected tags
 * must be present (§ Phase 9). The plans query also takes `activeOnly`, but
 * that stays component-local state (a toggle, not a shareable filter).
 */
export const maintenanceFilterParsers = {
  tagIds: parseAsArrayOf(parseAsString).withDefault([]),
} as const;
