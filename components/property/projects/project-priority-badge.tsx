"use client";

import { useTranslations } from "next-intl";

import type { ProjectPriority } from "@/api/generated";
import { Badge } from "@/components/ui/badge";

/**
 * Priority pill for a project, keyed off the generated `ProjectPriority` union.
 * The variant map is exhaustive over the union, so a new backend priority fails
 * to typecheck here until it's given a variant + label.
 */
const PRIORITY_VARIANT: Record<
  ProjectPriority,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  Low: "ghost",
  Medium: "secondary",
  High: "outline",
  Critical: "destructive",
};

export function ProjectPriorityBadge({
  priority,
}: {
  priority: ProjectPriority;
}) {
  const t = useTranslations("property.enums.projectPriority");
  return <Badge variant={PRIORITY_VARIANT[priority]}>{t(priority)}</Badge>;
}
