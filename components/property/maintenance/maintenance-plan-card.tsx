"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, Trash2Icon, XCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { MaintenancePlanResponse } from "@/api/generated";
import {
  deactivatePropertyMaintenancePlanMutation,
  deletePropertyMaintenancePlanMutation,
  listPropertyMaintenancePlansQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
} from "@/api/generated/@tanstack/react-query.gen";
import { handleProblem, type ProblemDetails } from "@/api/problems";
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
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";
import {
  FOCUS_RING_CLASS,
  focusElementId,
} from "@/lib/property/use-focus-target";
import { cn } from "@/lib/utils";

import { ActiveBadge } from "./badges";
import { Detail } from "./layout";
import { MaintenancePlanForm } from "./maintenance-plan-form";

export function MaintenancePlanCard({
  plan,
  activeOnly,
  horizonDays,
  canWrite,
  highlighted,
}: {
  plan: MaintenancePlanResponse;
  activeOnly: boolean;
  horizonDays: number;
  canWrite: boolean;
  highlighted: boolean;
}) {
  const t = useTranslations("property.maintenance.plans");
  const tf = useTranslations("property.maintenance.form");
  const tu = useTranslations("property.enums.recurrenceUnit");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [editOpen, setEditOpen] = useState(false);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: listPropertyMaintenancePlansQueryKey({
          query: { householdId, activeOnly },
        }),
      }),
      queryClient.invalidateQueries({
        queryKey: listPropertyUpcomingMaintenanceOccurrencesQueryKey({
          query: { householdId, horizonDays },
        }),
      }),
    ]);
  };

  const deleteMutation = useMutation({
    ...deletePropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("deletedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const deactivateMutation = useMutation({
    ...deactivatePropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("deactivatedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  return (
    <li
      id={focusElementId("plan", plan.planId)}
      className={cn("grid gap-3 border p-4", highlighted && FOCUS_RING_CLASS)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{plan.title}</h3>
            <ActiveBadge active={plan.isActive} />
          </div>
          {plan.description ? (
            <p className="max-w-prose text-sm text-muted-foreground">
              {plan.description}
            </p>
          ) : null}
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <PencilIcon />
              {t("edit")}
            </Button>
            {plan.isActive ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={deactivateMutation.isPending}
                onClick={() =>
                  deactivateMutation.mutate({
                    path: { planId: plan.planId },
                    query: { householdId },
                  })
                }
              >
                <XCircleIcon />
                {deactivateMutation.isPending
                  ? t("deactivating")
                  : t("deactivate")}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate({
                  path: { planId: plan.planId },
                  query: { householdId },
                })
              }
            >
              <Trash2Icon />
              {deleteMutation.isPending ? t("deleting") : t("delete")}
            </Button>
          </div>
        ) : null}
      </div>

      <dl className="grid gap-3 sm:grid-cols-4">
        <Detail label={t("area")}>{plan.areaName ?? "—"}</Detail>
        <Detail label={t("recurrence")}>
          {t("recurrenceValue", {
            interval: plan.recurrenceInterval,
            unit: tu(plan.recurrenceUnit),
          })}
        </Detail>
        <Detail label={t("anchorDate")}>
          {formatDateOnly(plan.anchorDate)}
        </Detail>
        <Detail label={t("leadTime")}>
          {t("leadTimeValue", { days: plan.leadTimeDays })}
        </Detail>
      </dl>

      <div className="grid gap-2">
        <TagChips tags={plan.tags} />
        {canWrite ? (
          <TagPicker
            targetType="MaintenancePlan"
            targetId={plan.planId}
            selectedTags={plan.tags ?? []}
            onAssigned={invalidate}
          />
        ) : null}
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{tf("editTitle")}</DialogTitle>
            <DialogDescription>{tf("help")}</DialogDescription>
          </DialogHeader>
          <MaintenancePlanForm
            plan={plan}
            activeOnly={activeOnly}
            horizonDays={horizonDays}
            onCancel={() => setEditOpen(false)}
            onSuccess={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </li>
  );
}
