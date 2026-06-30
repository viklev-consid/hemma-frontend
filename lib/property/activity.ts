import type { PropertyActivityTargetType } from "@/api/generated";
import { zPropertyActivityTargetType } from "@/api/generated/zod.gen";

/**
 * Property activity presentation glue (§ Phase 11).
 *
 * Two halves to the activity model, treated differently on purpose:
 *
 * - **`targetType` IS a closed union** (`PropertyActivityTargetType`) — safe to
 *   switch on exhaustively, so it gets an ordered option list + a label-key map
 *   (mirrors `lib/property/enums.ts`). A new backend target widens the union and
 *   breaks the map at compile time.
 * - **`verb` is an open `string`** — the backend keeps it extensible by design
 *   (decided 2026-06-15). We never switch on it. Render via an i18n override map
 *   (`property.activity.verb.<verb>`) when a label exists, else fall back to the
 *   humanized form below. Items also carry a backend `summary` sentence, which
 *   is the primary line in the feed; the humanized verb is a secondary chip.
 */

export const PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS: readonly PropertyActivityTargetType[] =
  zPropertyActivityTargetType.options;

export const PROPERTY_ACTIVITY_TARGET_TYPE_LABEL_KEY: Record<
  PropertyActivityTargetType,
  string
> = {
  Project: "property.activity.targetType.Project",
  MaintenancePlan: "property.activity.targetType.MaintenancePlan",
  MaintenanceOccurrence: "property.activity.targetType.MaintenanceOccurrence",
  PropertyIssue: "property.activity.targetType.PropertyIssue",
  HistoryEntry: "property.activity.targetType.HistoryEntry",
};

/**
 * Humanize an unknown verb into a readable label. Splits on camelCase
 * boundaries and any non-alphanumeric separator (`.`, `_`, `:`, `-`, space),
 * then renders sentence-case: first word capitalized, the rest lowercased.
 *
 *   "issue.reported"        → "Issue reported"
 *   "ProjectStatusChanged"  → "Project status changed"
 *   "maintenance_completed" → "Maintenance completed"
 *
 * Acronym runs are kept as words (`"PDFExported"` → "Pdf exported") — we favour
 * a predictable rule over a casing dictionary, since verbs are open-ended.
 */
export function humanizeVerb(verb: string): string {
  const words = verb
    // camelCase / PascalCase → space before each capital that starts a word
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    // any separator becomes a space
    .split(/[^a-zA-Z0-9]+/)
    .flatMap((chunk) => chunk.split(/\s+/))
    .filter(Boolean);

  if (words.length === 0) return verb;

  return words
    .map((word, index) =>
      index === 0
        ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        : word.toLowerCase(),
    )
    .join(" ");
}

/**
 * Deep-link target for an activity/summary item — also the canonical map for
 * property notification targets (§ Phase 12). Projects and issues have their own
 * detail routes. Maintenance plans/occurrences and history entries have no
 * per-record page, so they land on the relevant list route with a focus query
 * param (`?plan=`, `?occurrence=`, `?entry=`) that scrolls to and highlights the
 * row — see `lib/property/use-focus-target.ts`. The param is preserved verbatim
 * through `safeNotificationHref`, so a notification deep-link and an in-app
 * `<Link>` resolve identically and are refresh-safe. Returns `null` for an
 * unknown target type so callers render plain text instead of a dead link.
 */
export function activityTargetHref(
  slug: string,
  targetType: PropertyActivityTargetType,
  targetId: string,
): string | null {
  const base = `/app/h/${slug}/property`;
  const focus = encodeURIComponent(targetId);
  switch (targetType) {
    case "Project":
      return `${base}/projects/${targetId}`;
    case "PropertyIssue":
      return `${base}/issues/${targetId}`;
    case "MaintenancePlan":
      return `${base}/maintenance?plan=${focus}`;
    case "MaintenanceOccurrence":
      return `${base}/maintenance?occurrence=${focus}`;
    case "HistoryEntry":
      return `${base}/logbook?entry=${focus}`;
    default:
      return null;
  }
}
