"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import { useTranslations } from "next-intl";
import { PlusIcon } from "lucide-react";

import { listPropertyIssuesOptions } from "@/api/generated/@tanstack/react-query.gen";
import { AreaPicker } from "@/components/property/area-picker";
import { OverdueBadge } from "@/components/property/overdue-badge";
import { TagChips } from "@/components/property/tag-chips";
import { TagFilter } from "@/components/property/tag-filter";
import { IssueSeverityBadge } from "@/components/property/issues/issue-severity-badge";
import { IssueStatusBadge } from "@/components/property/issues/issue-status-badge";
import { ProjectListSkeleton } from "@/components/property/property-skeletons";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";
import {
  PROPERTY_ISSUE_SEVERITY_OPTIONS,
  PROPERTY_ISSUE_STATUS_OPTIONS,
} from "@/lib/property/enums";
import { issueFilterParsers } from "@/lib/property/issue-filters";
import { tagIdsFilterParam } from "@/lib/property/tags";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";

const ALL = "all";

export function IssuesListPage() {
  const t = useTranslations("property.issues");
  const ts = useTranslations("property.enums.issueStatus");
  const tv = useTranslations("property.enums.issueSeverity");
  const { householdId, slug } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);

  const [filters, setFilters] = useQueryStates(issueFilterParsers);
  const areaId = filters.areaId?.trim() ? filters.areaId.trim() : undefined;
  const tagIds = tagIdsFilterParam(filters.tagIds);
  const hasFilters =
    Boolean(filters.status) ||
    Boolean(filters.severity) ||
    Boolean(areaId) ||
    Boolean(tagIds);

  const { data, isLoading } = useQuery(
    listPropertyIssuesOptions({
      query: {
        householdId,
        status: filters.status ?? undefined,
        severity: filters.severity ?? undefined,
        areaId,
        tagIds,
      },
    }),
  );

  const issues = data?.issues ?? [];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-lg font-semibold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {canWrite ? (
          <Link
            href={`/app/h/${slug}/property/issues/new`}
            className={buttonVariants()}
          >
            <PlusIcon />
            <span>{t("new")}</span>
          </Link>
        ) : null}
      </div>

      <div className="grid gap-3 border p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end">
        <Field>
          <FieldLabel htmlFor="issue-status-filter">
            {t("filters.status")}
          </FieldLabel>
          <Select
            value={filters.status ?? ALL}
            onValueChange={(value) =>
              void setFilters({
                status:
                  value === ALL
                    ? null
                    : (value as (typeof PROPERTY_ISSUE_STATUS_OPTIONS)[number]),
              })
            }
          >
            <SelectTrigger id="issue-status-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("filters.all")}</SelectItem>
              {PROPERTY_ISSUE_STATUS_OPTIONS.map((status) => (
                <SelectItem key={status} value={status}>
                  {ts(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="issue-severity-filter">
            {t("filters.severity")}
          </FieldLabel>
          <Select
            value={filters.severity ?? ALL}
            onValueChange={(value) =>
              void setFilters({
                severity:
                  value === ALL
                    ? null
                    : (value as (typeof PROPERTY_ISSUE_SEVERITY_OPTIONS)[number]),
              })
            }
          >
            <SelectTrigger id="issue-severity-filter" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("filters.all")}</SelectItem>
              {PROPERTY_ISSUE_SEVERITY_OPTIONS.map((severity) => (
                <SelectItem key={severity} value={severity}>
                  {tv(severity)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="issue-area-filter">
            {t("filters.area")}
          </FieldLabel>
          <AreaPicker
            id="issue-area-filter"
            value={filters.areaId}
            onChange={(next) => void setFilters({ areaId: next })}
            showCreate={false}
            noneLabel={t("filters.all")}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="issue-tags-filter">
            {t("filters.tags")}
          </FieldLabel>
          <TagFilter
            id="issue-tags-filter"
            value={filters.tagIds}
            onValueChange={(next) => void setFilters({ tagIds: next })}
          />
        </Field>

        <Button
          variant="ghost"
          disabled={!hasFilters}
          onClick={() =>
            void setFilters({
              status: null,
              severity: null,
              areaId: null,
              tagIds: null,
            })
          }
        >
          {t("filters.clear")}
        </Button>
      </div>

      {isLoading ? (
        <ProjectListSkeleton />
      ) : issues.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>
              {hasFilters ? t("emptyFiltered.title") : t("empty.title")}
            </EmptyTitle>
            <EmptyDescription>
              {hasFilters
                ? t("emptyFiltered.description")
                : t("empty.description")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-3">
          {issues.map((issue) => (
            <li key={issue.issueId}>
              <Link
                href={`/app/h/${slug}/property/issues/${issue.issueId}`}
                className="grid gap-2 border p-4 transition-colors hover:bg-muted/50"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{issue.title}</span>
                  <div className="flex items-center gap-2">
                    <OverdueBadge
                      isOverdue={issue.isOverdue}
                      daysOverdue={issue.daysOverdue}
                    />
                    <IssueSeverityBadge severity={issue.severity} />
                    <IssueStatusBadge status={issue.status} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>{issue.areaName ?? t("row.noArea")}</span>
                  <span>
                    {issue.dueDate
                      ? t("row.dueDate", {
                          date: formatDateOnly(issue.dueDate),
                        })
                      : t("row.noDueDate")}
                  </span>
                </div>
                <TagChips tags={issue.tags} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
