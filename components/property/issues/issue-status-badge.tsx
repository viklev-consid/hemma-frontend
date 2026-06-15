"use client";

import { useTranslations } from "next-intl";

import type { PropertyIssueStatus } from "@/api/generated";
import { Badge } from "@/components/ui/badge";

/**
 * Status pill for an issue, keyed off the generated `PropertyIssueStatus` union.
 * The variant map is exhaustive over the union, so a new backend status fails
 * to typecheck here until it's given a variant + label.
 */
const STATUS_VARIANT: Record<
  PropertyIssueStatus,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  Open: "default",
  InProgress: "secondary",
  Resolved: "outline",
  Closed: "ghost",
};

export function IssueStatusBadge({ status }: { status: PropertyIssueStatus }) {
  const t = useTranslations("property.enums.issueStatus");
  return <Badge variant={STATUS_VARIANT[status]}>{t(status)}</Badge>;
}
