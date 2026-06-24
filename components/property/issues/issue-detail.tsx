"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { PencilIcon, Trash2Icon } from "lucide-react";

import type {
  IssueResponse,
  ProjectResponse,
  PropertyIssueStatus,
} from "@/api/generated";
import type { ProblemDetails } from "@/api/problems";
import { handleProblem } from "@/api/problems";
import {
  changePropertyIssueStatusMutation,
  deletePropertyIssueMutation,
  getPropertyIssueOptions,
  getPropertyIssueQueryKey,
  getPropertyProjectQueryKey,
  listPropertyIssuesQueryKey,
  listPropertyMaintenancePlansQueryKey,
  listPropertyProjectsQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
} from "@/api/generated/@tanstack/react-query.gen";
import { OverdueBadge } from "@/components/property/overdue-badge";
import { IssueLinks } from "@/components/property/issues/issue-links";
import { IssueForm } from "@/components/property/issues/issue-form";
import { IssueSeverityBadge } from "@/components/property/issues/issue-severity-badge";
import { IssueStatusBadge } from "@/components/property/issues/issue-status-badge";
import { PromoteIssueDialog } from "@/components/property/issues/promote-issue-dialog";
import { PropertyCardSkeleton } from "@/components/property/property-skeletons";
import { TagChips } from "@/components/property/tag-chips";
import { TagPicker } from "@/components/property/tag-picker";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";
import { PROPERTY_ISSUE_STATUS_OPTIONS } from "@/lib/property/enums";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2 border p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function IssueDetail({ issueId }: { issueId: string }) {
  const t = useTranslations("property.issues.detail");
  const td = useTranslations("property.issues.deleteConfirm");
  const ts = useTranslations("property.issues.statusControl");
  const te = useTranslations("property.enums.issueStatus");
  const tt = useTranslations("property.tags");
  const { householdId, slug } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);
  const queryClient = useQueryClient();
  const { push } = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const {
    data: issue,
    isLoading,
    isError,
  } = useQuery(
    getPropertyIssueOptions({
      path: { issueId },
      query: { householdId },
    }),
  );

  const deleteMutation = useMutation({
    ...deletePropertyIssueMutation(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
      });
      toast.success(td("deletedToast"));
      push(`/app/h/${slug}/property/issues`);
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const statusMutation = useMutation({
    ...changePropertyIssueStatusMutation(),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
        }),
        queryClient.invalidateQueries({
          queryKey: getPropertyIssueQueryKey({
            path: { issueId },
            query: { householdId },
          }),
        }),
        // Linked project/maintenance surfaces render this issue's status, so
        // refresh whichever the issue is linked to. Skipped when there is no
        // link, to avoid needless refetches.
        ...(issue?.linkedProjectId
          ? [
              queryClient.invalidateQueries({
                queryKey: getPropertyProjectQueryKey({
                  path: { projectId: issue.linkedProjectId },
                  query: { householdId },
                }),
              }),
              queryClient.invalidateQueries({
                queryKey: listPropertyProjectsQueryKey({
                  query: { householdId },
                }),
              }),
            ]
          : []),
        ...(issue?.linkedMaintenancePlanId
          ? [
              queryClient.invalidateQueries({
                queryKey: listPropertyMaintenancePlansQueryKey({
                  query: { householdId },
                }),
              }),
            ]
          : []),
        ...(issue?.linkedMaintenanceOccurrenceId
          ? [
              queryClient.invalidateQueries({
                queryKey: listPropertyUpcomingMaintenanceOccurrencesQueryKey({
                  query: { householdId },
                }),
              }),
            ]
          : []),
      ]);
      toast.success(ts("updatedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  if (isLoading) {
    return <PropertyCardSkeleton />;
  }

  if (isError || !issue) {
    // 404 (not found / no access) and anything else land on the same terminal
    // state — there's no issue to render either way.
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{t("notFound.title")}</EmptyTitle>
          <EmptyDescription>{t("notFound.description")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const invalidateIssue = () => {
    queryClient.invalidateQueries({
      queryKey: getPropertyIssueQueryKey({
        path: { issueId },
        query: { householdId },
      }),
    });
    // The list query renders tag chips with a 30s staleTime — bust it too so a
    // back-navigation doesn't show stale tags.
    queryClient.invalidateQueries({
      queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
    });
  };

  // Seed both caches from the single promote response and navigate — no GET on
  // the new project (mirrors promoteOccurrence, §Phase 10).
  const handlePromoted = (response: {
    issue: IssueResponse;
    project: ProjectResponse;
  }) => {
    queryClient.setQueryData(
      getPropertyIssueQueryKey({
        path: { issueId },
        query: { householdId },
      }),
      response.issue,
    );
    queryClient.setQueryData(
      getPropertyProjectQueryKey({
        path: { projectId: response.project.projectId },
        query: { householdId },
      }),
      response.project,
    );
    void queryClient.invalidateQueries({
      queryKey: listPropertyProjectsQueryKey({ query: { householdId } }),
    });
    void queryClient.invalidateQueries({
      queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
    });
    push(`/app/h/${slug}/property/projects/${response.project.projectId}`);
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-semibold">{issue.title}</h1>
            <IssueStatusBadge status={issue.status} />
            <IssueSeverityBadge severity={issue.severity} />
            <OverdueBadge
              isOverdue={issue.isOverdue}
              daysOverdue={issue.daysOverdue}
            />
          </div>
          {issue.description ? (
            <p className="max-w-prose text-sm text-muted-foreground">
              {issue.description}
            </p>
          ) : null}
        </div>
        {canWrite ? (
          <div className="flex gap-2">
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" size="sm">
                    <PencilIcon />
                    <span>{t("edit")}</span>
                  </Button>
                }
              />
              <DialogContent className="max-w-xl">
                <DialogHeader>
                  <DialogTitle>{issue.title}</DialogTitle>
                </DialogHeader>
                <IssueForm
                  issue={issue}
                  onSuccess={() => setEditOpen(false)}
                  onCancel={() => setEditOpen(false)}
                />
              </DialogContent>
            </Dialog>

            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button variant="ghost" size="sm">
                    <Trash2Icon />
                    <span>{t("delete")}</span>
                  </Button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{td("title")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {td("description", { title: issue.title })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{td("cancel")}</AlertDialogCancel>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      deleteMutation.mutate({
                        path: { issueId },
                        query: { householdId },
                      })
                    }
                  >
                    {deleteMutation.isPending ? td("deleting") : td("confirm")}
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : null}
      </div>

      <dl className="grid gap-4 border p-4 sm:grid-cols-2">
        <Detail label={t("area")}>{issue.areaName ?? "—"}</Detail>
        <Detail label={t("severity")}>
          <IssueSeverityBadge severity={issue.severity} />
        </Detail>
        <Detail label={t("dueDate")}>
          {issue.dueDate ? formatDateOnly(issue.dueDate) : "—"}
        </Detail>
        <Detail label={t("reportedAt")}>
          {formatDateOnly(issue.reportedAt.slice(0, 10))}
        </Detail>
        {issue.resolvedAt ? (
          <Detail label={t("resolvedAt")}>
            {formatDateOnly(issue.resolvedAt.slice(0, 10))}
          </Detail>
        ) : null}
        {issue.closedAt ? (
          <Detail label={t("closedAt")}>
            {formatDateOnly(issue.closedAt.slice(0, 10))}
          </Detail>
        ) : null}
      </dl>

      <Section title={tt("section.title")}>
        <TagChips tags={issue.tags} />
        {canWrite ? (
          <TagPicker
            targetType="Issue"
            targetId={issueId}
            selectedTags={issue.tags ?? []}
            onAssigned={invalidateIssue}
          />
        ) : null}
      </Section>

      {canWrite ? (
        <Section title={ts("title")}>
          <Field>
            <FieldLabel htmlFor="issue-status">{ts("label")}</FieldLabel>
            <FieldContent>
              <Select
                value={issue.status}
                onValueChange={(status) => {
                  if (!status || status === issue.status) return;
                  statusMutation.mutate({
                    path: { issueId },
                    body: {
                      householdId,
                      status: status as PropertyIssueStatus,
                    },
                  });
                }}
                disabled={statusMutation.isPending}
              >
                <SelectTrigger id="issue-status" className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROPERTY_ISSUE_STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status} value={status}>
                      {te(status)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldContent>
          </Field>
          <p className="text-xs text-muted-foreground">
            {statusMutation.isPending ? ts("saving") : ts("hint")}
          </p>
        </Section>
      ) : null}

      <IssueLinks
        issue={issue}
        householdSlug={slug}
        canWrite={canWrite}
        onChanged={invalidateIssue}
      />

      <Section title={t("notes")}>
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">
          {issue.notes || t("noNotes")}
        </p>
      </Section>

      {canWrite ? (
        <PromoteIssueDialog issue={issue} onPromoted={handlePromoted} />
      ) : null}
    </div>
  );
}
