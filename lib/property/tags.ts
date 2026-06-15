import type { PropertyTagResponse } from "@/api/generated";

/**
 * Pure tag helpers — the catalog/picker logic kept out of the React components
 * so it can be unit-tested (mirrors `lib/property/maintenance.ts`).
 *
 * Tags are archived (never deleted) like areas (§1.16). The picker shows the
 * non-archived catalog plus any already-selected archived tags, so editing a
 * record that carries a since-archived tag doesn't silently drop it. Names are
 * sorted case-insensitively for a stable option order (tags are not
 * reorderable, unlike areas — there is no `sortOrder`).
 */

/** Sort tags by name, case-insensitive, for a stable option/chip order. */
export function sortTagsByName(
  tags: readonly PropertyTagResponse[],
): PropertyTagResponse[] {
  return [...tags].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

/**
 * Options to show in a `TagPicker`: every non-archived tag, plus any tag whose
 * id is in `selectedTagIds` even if it has since been archived (so the current
 * assignment stays visible/removable). Sorted by name.
 */
export function visibleTagOptions(
  tags: readonly PropertyTagResponse[],
  selectedTagIds: readonly string[],
): PropertyTagResponse[] {
  const selected = new Set(selectedTagIds);
  return sortTagsByName(
    tags.filter((tag) => !tag.isArchived || selected.has(tag.tagId)),
  );
}

/** True when two id collections contain the same set (order-independent). */
export function sameTagIdSet(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/**
 * Normalize a `tagIds` filter for a list query: an empty selection becomes
 * `undefined` so the param is omitted rather than sent as an empty array.
 */
export function tagIdsFilterParam(
  ids: readonly string[],
): string[] | undefined {
  return ids.length > 0 ? [...ids] : undefined;
}
