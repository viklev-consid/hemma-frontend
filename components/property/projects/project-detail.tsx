"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2Icon, PencilIcon, Trash2Icon } from "lucide-react";

import type {
  ProjectStatus,
  SuggestedHistoryEntryResponse,
} from "@/api/generated";
import type { ProblemDetails } from "@/api/problems";
import { handleProblem } from "@/api/problems";
import {
  changePropertyProjectStatusMutation,
  deletePropertyProjectMutation,
  getPropertyProjectBudgetOptions,
  getPropertyProjectBudgetQueryKey,
  getPropertyProjectOptions,
  getPropertyProjectQueryKey,
  listPropertyIssuesQueryKey,
  listPropertyProjectsQueryKey,
} from "@/api/generated/@tanstack/react-query.gen";
import { Money } from "@/components/economy/money";
import { OverdueBadge } from "@/components/property/overdue-badge";
import { HistoryEntryForm } from "@/components/property/logbook/history-entry-form";
import { ProjectForm } from "@/components/property/projects/project-form";
import { ProjectNestedCollections } from "@/components/property/projects/project-nested-collections";
import { ProjectPriorityBadge } from "@/components/property/projects/project-priority-badge";
import { ProjectStatusBadge } from "@/components/property/projects/project-status-badge";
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
  DialogDescription,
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
import { PROJECT_STATUS_OPTIONS } from "@/lib/property/enums";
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

function SuggestedHistoryPrompt({
  draft,
  householdId,
  onDismiss,
}: {
  draft: SuggestedHistoryEntryResponse;
  householdId: string;
  onDismiss: () => void;
}) {
  const t = useTranslations("property.projects.suggestedHistory");
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <section className="grid gap-3 border border-dashed p-4">
      <div className="flex items-start gap-3">
        <CheckCircle2Icon className="mt-0.5 size-4 text-emerald-600" />
        <div className="grid gap-1">
          <h2 className="text-sm font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("description", {
              title: draft.title,
              date: formatDateOnly(draft.date),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          {t("addCta")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
          {t("dismiss")}
        </Button>
      </div>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("createTitle")}</DialogTitle>
            <DialogDescription>{t("createDescription")}</DialogDescription>
          </DialogHeader>
          <HistoryEntryForm
            householdId={householdId}
            mode="create"
            initialValues={draft}
            onCancel={() => setCreateOpen(false)}
            onSuccess={() => {
              setCreateOpen(false);
              onDismiss();
            }}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function ProjectDetail({ projectId }: { projectId: string }) {
  const t = useTranslations("property.projects.detail");
  const td = useTranslations("property.projects.deleteConfirm");
  const ts = useTranslations("property.projects.statusControl");
  const tb = useTranslations("property.projects.budget");
  const te = useTranslations("property.enums.projectStatus");
  const tt = useTranslations("property.tags");
  const { householdId, slug } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);
  const queryClient = useQueryClient();
  const { push } = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [pendingDoneStatus, setPendingDoneStatus] =
    useState<ProjectStatus | null>(null);
  const [suggestedHistoryDraft, setSuggestedHistoryDraft] =
    useState<SuggestedHistoryEntryResponse | null>(null);

  const {
    data: project,
    isLoading,
    isError,
  } = useQuery(
    getPropertyProjectOptions({
      path: { projectId },
      query: { householdId },
    }),
  );

  const { data: budget, isLoading: isBudgetLoading } = useQuery(
    getPropertyProjectBudgetOptions({
      path: { projectId },
      query: { householdId },
    }),
  );

  const deleteMutation = useMutation({
    ...deletePropertyProjectMutation(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: listPropertyProjectsQueryKey({ query: { householdId } }),
      });
      toast.success(td("deletedToast"));
      push(`/app/h/${slug}/property/projects`);
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const statusMutation = useMutation({
    ...changePropertyProjectStatusMutation(),
    onSuccess: async (response) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: listPropertyProjectsQueryKey({ query: { householdId } }),
        }),
        queryClient.invalidateQueries({
          queryKey: getPropertyProjectQueryKey({
            path: { projectId },
            query: { householdId },
          }),
        }),
        queryClient.invalidateQueries({
          queryKey: getPropertyProjectBudgetQueryKey({
            path: { projectId },
            query: { householdId },
          }),
        }),
        // Completing a project auto-closes its linked issues server-side
        // (§Phase 10). Refresh the issues list so those closures surface.
        queryClient.invalidateQueries({
          queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
        }),
      ]);
      setSuggestedHistoryDraft(response.suggestedHistoryEntry);
      setPendingDoneStatus(null);
      toast.success(ts("updatedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  if (isLoading) {
    return <PropertyCardSkeleton />;
  }

  if (isError || !project) {
    // 404 (not found / no access) and anything else land on the same terminal
    // state — there's no project to render either way.
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{t("notFound.title")}</EmptyTitle>
          <EmptyDescription>{t("notFound.description")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const hasDates = project.targetStartDate || project.targetEndDate;
  const unfinishedTasks = project.tasks.filter(
    (task) => task.status !== "Done",
  );

  const changeStatus = (status: ProjectStatus) => {
    statusMutation.mutate({
      path: { projectId },
      body: { householdId, status },
    });
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-lg font-semibold">{project.name}</h1>
            <ProjectStatusBadge status={project.status} />
            <ProjectPriorityBadge priority={project.priority} />
            <OverdueBadge
              isOverdue={project.isOverdue}
              daysOverdue={project.daysOverdue}
            />
          </div>
          {project.description ? (
            <p className="max-w-prose text-sm text-muted-foreground">
              {project.description}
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
                  <DialogTitle>{project.name}</DialogTitle>
                </DialogHeader>
                <ProjectForm
                  project={project}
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
                    {td("description", { name: project.name })}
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
                        path: { projectId },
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
        <Detail label={t("area")}>{project.areaName ?? "—"}</Detail>
        <Detail label={t("priority")}>
          <ProjectPriorityBadge priority={project.priority} />
        </Detail>
        <Detail label={t("targetDates")}>
          {hasDates
            ? t("dateRange", {
                start: formatDateOnly(project.targetStartDate) || "…",
                end: formatDateOnly(project.targetEndDate) || "…",
              })
            : "—"}
        </Detail>
        <Detail label={t("budgetEstimate")}>
          {project.budgetEstimate ? (
            <Money value={project.budgetEstimate} />
          ) : (
            "—"
          )}
        </Detail>
        {project.completedAt ? (
          <Detail label={t("completedAt")}>
            {formatDateOnly(project.completedAt.slice(0, 10))}
          </Detail>
        ) : null}
      </dl>

      <Section title={tt("section.title")}>
        <TagChips tags={project.tags} />
        {canWrite ? (
          <TagPicker
            targetType="Project"
            targetId={projectId}
            selectedTags={project.tags ?? []}
            onAssigned={() => {
              queryClient.invalidateQueries({
                queryKey: getPropertyProjectQueryKey({
                  path: { projectId },
                  query: { householdId },
                }),
              });
              // The list query renders tag chips with a 30s staleTime — bust it
              // too so a back-navigation doesn't show stale tags.
              queryClient.invalidateQueries({
                queryKey: listPropertyProjectsQueryKey({
                  query: { householdId },
                }),
              });
            }}
          />
        ) : null}
      </Section>

      {suggestedHistoryDraft ? (
        <SuggestedHistoryPrompt
          draft={suggestedHistoryDraft}
          householdId={householdId}
          onDismiss={() => setSuggestedHistoryDraft(null)}
        />
      ) : null}

      {canWrite ? (
        <Section title={ts("title")}>
          <AlertDialog
            open={pendingDoneStatus === "Done"}
            onOpenChange={(open) => {
              if (!open) setPendingDoneStatus(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{ts("doneGate.title")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {ts("doneGate.description", {
                    name: project.name,
                    count: unfinishedTasks.length,
                  })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{ts("doneGate.cancel")}</AlertDialogCancel>
                <Button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => changeStatus("Done")}
                >
                  {statusMutation.isPending
                    ? ts("saving")
                    : ts("doneGate.confirm")}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Field>
            <FieldLabel htmlFor="project-status">{ts("label")}</FieldLabel>
            <FieldContent>
              <Select
                value={project.status}
                onValueChange={(status) => {
                  if (!status || status === project.status) return;
                  const nextStatus = status as ProjectStatus;
                  if (nextStatus === "Done" && unfinishedTasks.length > 0) {
                    setPendingDoneStatus(nextStatus);
                    return;
                  }
                  changeStatus(nextStatus);
                }}
                disabled={statusMutation.isPending}
              >
                <SelectTrigger id="project-status" className="w-full sm:w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_STATUS_OPTIONS.map((status) => (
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

      <Section title={tb("title")}>
        {isBudgetLoading ? (
          <div className="text-sm text-muted-foreground">{tb("loading")}</div>
        ) : budget ? (
          <dl className="grid gap-4 sm:grid-cols-4">
            <Detail label={tb("estimate")}>
              {budget.estimate ? <Money value={budget.estimate} /> : "—"}
            </Detail>
            <Detail label={tb("linkedTotal")}>
              <Money value={budget.linkedTotal} />
            </Detail>
            <Detail label={tb("remaining")}>
              {budget.remaining ? <Money value={budget.remaining} /> : "—"}
            </Detail>
            <Detail label={tb("transactionCount")}>
              {budget.transactionCount}
            </Detail>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{tb("unavailable")}</p>
        )}
      </Section>

      <Section title={t("notes")}>
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">
          {project.notes || t("noNotes")}
        </p>
      </Section>

      <ProjectNestedCollections
        project={project}
        householdId={householdId}
        householdSlug={slug}
        canWrite={canWrite}
      />
    </div>
  );
}
