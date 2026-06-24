"use client";

import { useTranslations } from "next-intl";

import type { MaintenanceOccurrenceStatus } from "@/api/generated";
import { Badge } from "@/components/ui/badge";

export function OccurrenceStatusBadge({
  status,
}: {
  status: MaintenanceOccurrenceStatus;
}) {
  const t = useTranslations("property.enums.occurrenceStatus");
  const variant =
    status === "Done"
      ? "default"
      : status === "Skipped"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{t(status)}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  const t = useTranslations("property.maintenance.planStatus");
  return (
    <Badge variant={active ? "default" : "secondary"}>
      {active ? t("active") : t("inactive")}
    </Badge>
  );
}
