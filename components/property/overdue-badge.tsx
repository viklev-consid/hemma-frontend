"use client";

import { useTranslations } from "next-intl";
import { AlertTriangleIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";

/**
 * Overdue pill driven purely by the server-computed `{ isOverdue, daysOverdue }`
 * triple (Property plan §1.17). Overdue is computed server-side at read time
 * against UTC "today" — **never recompute it client-side** from
 * `dueDate`/`targetEndDate`, or the UI disagrees with the server near timezone
 * midnight. The value goes stale across day boundaries; React Query's
 * refetch-on-focus refreshes it (the default in this app's query client).
 *
 * `daysOverdue` is an int32 from the backend — render it as-is, no `Number()`
 * coercion. Renders nothing when the record isn't overdue.
 */
export function OverdueBadge({
  isOverdue,
  daysOverdue,
}: {
  isOverdue: boolean;
  daysOverdue: number;
}) {
  const t = useTranslations("property.overdue");
  if (!isOverdue) return null;
  return (
    <Badge variant="destructive">
      <AlertTriangleIcon />
      {daysOverdue > 0 ? t("days", { days: daysOverdue }) : t("label")}
    </Badge>
  );
}
