import type { CSSProperties } from "react";

import type { PropertyTagResponse } from "@/api/generated";
import { Badge } from "@/components/ui/badge";
import { sortTagsByName } from "@/lib/property/tags";

type TagChipsProps = {
  /** Tags from a record's `tags` field. Code `record.tags ?? []` at the call site. */
  tags: readonly PropertyTagResponse[] | undefined | null;
  className?: string;
};

/**
 * Renders a record's assigned tags as chips (§1.19). Reads from the record's
 * own `tags` (the read endpoint is the source of truth — the AssignTags
 * mutation echoes an empty set by design), so callers refetch after assigning
 * rather than reading the mutation response. Renders nothing when empty.
 *
 * A tag's optional `color` (a CSS color string) tints the chip; without one it
 * falls back to the neutral `secondary` badge.
 */
export function TagChips({ tags, className }: TagChipsProps) {
  const list = sortTagsByName(tags ?? []);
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
