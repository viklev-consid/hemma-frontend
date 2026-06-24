"use client";

import { useReducer } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlarmClockIcon,
  BellOffIcon,
  CheckCircle2Icon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type {
  SuggestedHistoryEntryResponse,
  UpcomingOccurrenceItem,
} from "@/api/generated";
import {
  clearPropertyMaintenanceOccurrenceSnoozeMutation,
  completePropertyMaintenanceOccurrenceMutation,
  listPropertyProjectsQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
  promotePropertyMaintenanceOccurrenceMutation,
  skipPropertyMaintenanceOccurrenceMutation,
  snoozePropertyMaintenanceOccurrenceMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import {
  zCompleteOccurrenceRequest,
  zSkipOccurrenceRequest,
  zSnoozeOccurrenceRequest,
} from "@/api/generated/zod.gen";
import {
  handleProblem,
  partitionFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { OverdueBadge } from "@/components/property/overdue-badge";
import { TagChips } from "@/components/property/tag-chips";
import { TagPicker } from "@/components/property/tag-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly, todayDateOnly } from "@/lib/property/dates";
import {
  OCCURRENCE_DIALOG_INITIAL_STATE,
  occurrenceDialogReducer,
} from "@/lib/property/maintenance-dialogs";
import {
  FOCUS_RING_CLASS,
  focusElementId,
} from "@/lib/property/use-focus-target";
import { cn } from "@/lib/utils";

import { OccurrenceStatusBadge } from "./badges";
import {
  NOTES_MAX,
  PROMOTE_VISIBLE_FIELDS,
  SNOOZE_VISIBLE_FIELDS,
} from "./constants";
import { NotesDialogBody } from "./notes-dialog-body";
import { PromoteOccurrenceForm } from "./promote-occurrence-form";

export function OccurrenceRow({
  occurrence,
  horizonDays,
  householdSlug,
  canWrite,
  highlighted,
  onSuggestedHistory,
}: {
  occurrence: UpcomingOccurrenceItem;
  horizonDays: number;
  householdSlug: string;
  canWrite: boolean;
  highlighted: boolean;
  onSuggestedHistory: (draft: SuggestedHistoryEntryResponse | null) => void;
}) {
  const t = useTranslations("property.maintenance.occurrences");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const { push } = useRouter();
  const [dialogState, dispatchDialog] = useReducer(
    occurrenceDialogReducer,
    OCCURRENCE_DIALOG_INITIAL_STATE,
  );

  const invalidateOccurrences = async () => {
    await queryClient.invalidateQueries({
      queryKey: listPropertyUpcomingMaintenanceOccurrencesQueryKey({
        query: { householdId, horizonDays },
      }),
    });
  };

  const completeMutation = useMutation({
    ...completePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await invalidateOccurrences();
      onSuggestedHistory(response.suggestedHistoryEntry);
      toast.success(
        response.nextOccurrence
          ? t("completedWithNext", {
              date: formatDateOnly(response.nextOccurrence.dueDate),
            })
          : t("completedToast"),
      );
      dispatchDialog({ type: "resetNotesAndDialogs" });
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const skipMutation = useMutation({
    ...skipPropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await invalidateOccurrences();
      toast.success(
        response.nextOccurrence
          ? t("skippedWithNext", {
              date: formatDateOnly(response.nextOccurrence.dueDate),
            })
          : t("skippedToast"),
      );
      dispatchDialog({ type: "resetNotesAndDialogs" });
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const promoteMutation = useMutation({
    ...promotePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await Promise.all([
        invalidateOccurrences(),
        queryClient.invalidateQueries({
          queryKey: listPropertyProjectsQueryKey({ query: { householdId } }),
        }),
      ]);
      toast.success(t("promotedToast"));
      push(
        `/app/h/${householdSlug}/property/projects/${response.project.projectId}`,
      );
    },
    onError: (error) => {
      const errors = partitionFieldErrors(
        error as unknown as ProblemDetails,
        PROMOTE_VISIBLE_FIELDS,
      );
      if (Object.keys(errors).length > 0) {
        dispatchDialog({ type: "fieldErrors", fieldErrors: errors });
      }
    },
  });

  const snoozeMutation = useMutation({
    ...snoozePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async () => {
      await invalidateOccurrences();
      toast.success(t("snoozedToast"));
      dispatchDialog({ type: "resetSnooze" });
    },
    onError: (error) => {
      const errors = partitionFieldErrors(
        error as unknown as ProblemDetails,
        SNOOZE_VISIBLE_FIELDS,
      );
      if (Object.keys(errors).length > 0) {
        dispatchDialog({ type: "fieldErrors", fieldErrors: errors });
      }
    },
  });

  const clearSnoozeMutation = useMutation({
    ...clearPropertyMaintenanceOccurrenceSnoozeMutation(),
    onSuccess: async () => {
      await invalidateOccurrences();
      toast.success(t("snoozeClearedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const submitComplete = () => {
    const parsed = zCompleteOccurrenceRequest.safeParse({
      householdId,
      notes: dialogState.notes.trim() || null,
    });
    if (!parsed.success) return;
    completeMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  const submitSnooze = () => {
    // The backend rejects a past/today `snoozedUntil`; validate before submit
    // (DateOnly lexical compare, §1.18) and surface a field error otherwise.
    if (
      !dialogState.snoozeUntil ||
      dialogState.snoozeUntil <= todayDateOnly()
    ) {
      dispatchDialog({
        type: "fieldErrors",
        fieldErrors: { snoozedUntil: t("snoozeFuture") },
      });
      return;
    }
    const parsed = zSnoozeOccurrenceRequest.safeParse({
      householdId,
      snoozedUntil: dialogState.snoozeUntil,
      reason: dialogState.snoozeReason.trim() || null,
    });
    if (!parsed.success) {
      dispatchDialog({
        type: "fieldErrors",
        fieldErrors: { snoozedUntil: t("snoozeFuture") },
      });
      return;
    }
    snoozeMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  const submitSkip = () => {
    const parsed = zSkipOccurrenceRequest.safeParse({
      householdId,
      notes: dialogState.notes.trim() || null,
    });
    if (!parsed.success) return;
    skipMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  return (
    <li
      id={focusElementId("occurrence", occurrence.occurrenceId)}
      className={cn("grid gap-3 border p-4", highlighted && FOCUS_RING_CLASS)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold">{occurrence.planTitle}</h4>
            <OccurrenceStatusBadge status={occurrence.status} />
            {/* A snoozed-but-past-due occurrence still reports isOverdue:true
                (§1.18) — render the overdue badge alongside the snooze info. */}
            <OverdueBadge
              isOverdue={occurrence.isOverdue}
              daysOverdue={occurrence.daysOverdue}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{occurrence.areaName ?? t("noArea")}</span>
            <span>
              {t("dueDate", { date: formatDateOnly(occurrence.dueDate) })}
            </span>
          </div>
          {occurrence.snoozedUntil ? (
            <p className="text-xs text-muted-foreground">
              {t("snoozedUntil", {
                date: formatDateOnly(occurrence.snoozedUntil),
              })}
              {occurrence.snoozeReason
                ? ` · ${t("snoozeReasonLabel")}: ${occurrence.snoozeReason}`
                : null}
            </p>
          ) : null}
        </div>
        {canWrite && occurrence.status === "Upcoming" ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                dispatchDialog({ type: "openComplete", open: true })
              }
            >
              <CheckCircle2Icon />
              {t("complete")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatchDialog({ type: "openSkip", open: true })}
            >
              <XCircleIcon />
              {t("skip")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatchDialog({ type: "openSnooze", open: true })}
            >
              <AlarmClockIcon />
              {t("snooze")}
            </Button>
            {occurrence.snoozedUntil ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={clearSnoozeMutation.isPending}
                onClick={() =>
                  clearSnoozeMutation.mutate({
                    path: { occurrenceId: occurrence.occurrenceId },
                    query: { householdId },
                  })
                }
              >
                <BellOffIcon />
                {clearSnoozeMutation.isPending
                  ? t("clearingSnooze")
                  : t("clearSnooze")}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                dispatchDialog({ type: "openPromote", open: true })
              }
            >
              <WrenchIcon />
              {t("promote")}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-2">
        <TagChips tags={occurrence.tags} />
        {canWrite ? (
          <TagPicker
            targetType="MaintenanceOccurrence"
            targetId={occurrence.occurrenceId}
            selectedTags={occurrence.tags ?? []}
            onAssigned={invalidateOccurrences}
          />
        ) : null}
      </div>

      <Dialog
        open={dialogState.completeOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openComplete", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("completeTitle")}</DialogTitle>
          </DialogHeader>
          <NotesDialogBody
            notes={dialogState.notes}
            pending={completeMutation.isPending}
            submitLabel={t("complete")}
            onNotesChange={(notes) => dispatchDialog({ type: "notes", notes })}
            onCancel={() =>
              dispatchDialog({ type: "openComplete", open: false })
            }
            onSubmit={submitComplete}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.skipOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openSkip", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("skipTitle")}</DialogTitle>
          </DialogHeader>
          <NotesDialogBody
            notes={dialogState.notes}
            pending={skipMutation.isPending}
            submitLabel={t("skip")}
            onNotesChange={(notes) => dispatchDialog({ type: "notes", notes })}
            onCancel={() => dispatchDialog({ type: "openSkip", open: false })}
            onSubmit={submitSkip}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.snoozeOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openSnooze", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("snoozeTitle")}</DialogTitle>
            <DialogDescription>{t("snoozeDescription")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field data-invalid={Boolean(dialogState.fieldErrors.snoozedUntil)}>
              <FieldLabel htmlFor="snooze-until">
                {t("snoozeUntil.label")}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="snooze-until"
                  type="date"
                  min={todayDateOnly()}
                  value={dialogState.snoozeUntil}
                  onChange={(event) =>
                    dispatchDialog({
                      type: "snoozeUntil",
                      snoozeUntil: event.target.value,
                    })
                  }
                  aria-invalid={Boolean(dialogState.fieldErrors.snoozedUntil)}
                />
                <FieldError>{dialogState.fieldErrors.snoozedUntil}</FieldError>
              </FieldContent>
            </Field>
            <Field data-invalid={Boolean(dialogState.fieldErrors.reason)}>
              <FieldLabel htmlFor="snooze-reason">
                {t("snoozeReason.label")}
              </FieldLabel>
              <FieldContent>
                <Textarea
                  id="snooze-reason"
                  maxLength={NOTES_MAX}
                  value={dialogState.snoozeReason}
                  onChange={(event) =>
                    dispatchDialog({
                      type: "snoozeReason",
                      snoozeReason: event.target.value,
                    })
                  }
                  aria-invalid={Boolean(dialogState.fieldErrors.reason)}
                />
                <FieldError>{dialogState.fieldErrors.reason}</FieldError>
              </FieldContent>
            </Field>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  dispatchDialog({ type: "openSnooze", open: false })
                }
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                disabled={snoozeMutation.isPending}
                onClick={submitSnooze}
              >
                {snoozeMutation.isPending ? t("saving") : t("snooze")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.promoteOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openPromote", open })}
      >
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("promoteTitle")}</DialogTitle>
            <DialogDescription>{t("promoteDescription")}</DialogDescription>
          </DialogHeader>
          <PromoteOccurrenceForm
            occurrence={occurrence}
            fieldErrors={dialogState.fieldErrors}
            isPending={promoteMutation.isPending}
            onCancel={() =>
              dispatchDialog({ type: "openPromote", open: false })
            }
            onSubmit={(body) =>
              promoteMutation.mutate({
                path: { occurrenceId: occurrence.occurrenceId },
                body,
              })
            }
          />
        </DialogContent>
      </Dialog>
    </li>
  );
}
