"use client";

import { useTranslations } from "next-intl";

import type { PropertyIssueSeverity } from "@/api/generated";
import { Badge } from "@/components/ui/badge";

/**
 * Severity pill for an issue, keyed off the generated `PropertyIssueSeverity`
 * union. The variant map is exhaustive over the union, so a new backend
 * severity fails to typecheck here until it's given a variant + label.
 */
const SEVERITY_VARIANT: Record<
  PropertyIssueSeverity,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  Low: "ghost",
  Medium: "secondary",
  High: "outline",
  Critical: "destructive",
};

export function IssueSeverityBadge({
  severity,
}: {
  severity: PropertyIssueSeverity;
}) {
  const t = useTranslations("property.enums.issueSeverity");
  return <Badge variant={SEVERITY_VARIANT[severity]}>{t(severity)}</Badge>;
}
