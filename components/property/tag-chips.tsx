import type { CSSProperties } from "react";

import { Badge } from "@/components/ui/badge";

/**
 * The minimal shape a chip needs. Both `PropertyTagResponse` (records, picker)
 * and `TimelineTagResponse` (inline timeline tags, § Phase 11) satisfy it, so
 * one chip renderer serves both without coupling to either full DTO.
 */
type TagChip = {
  tagId: string;
  name: string;
  color: null | string;
};

type TagChipsProps = {
  /** Tags from a record's `tags` field. Code `record.tags ?? []` at the call site. */
  tags: readonly TagChip[] | undefined | null;
  className?: string;
};

/**
 * Renders a record's assigned tags as chips (§1.19). Reads from the record's
 * own `tags` (the read endpoint is the source of truth — the AssignTags
 * mutation echoes an empty set by design), so callers refetch after assigning
 * rather than reading the mutation response. Renders nothing when empty.
 *
 * A tag's optional `color` (a CSS color string) tints the chip; without one it
 * falls back to the neutral `secondary` badge. Sorted by name (case-insensitive)
 * for a stable chip order.
 */
export function TagChips({ tags, className }: TagChipsProps) {
  const list = [...(tags ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
  if (list.length === 0) return null;

  return (
    <div className={className ?? "flex flex-wrap gap-1"}>
      {list.map((tag) =>
        tag.color ? (
          <Badge
            key={tag.tagId}
            variant="outline"
            style={
              {
                borderColor: tag.color,
                color: tag.color,
              } as CSSProperties
            }
          >
            {tag.name}
          </Badge>
        ) : (
          <Badge key={tag.tagId} variant="secondary">
            {tag.name}
          </Badge>
        ),
      )}
    </div>
  );
}
