"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type {
  MaintenancePlanResponse,
  MaintenanceRecurrenceUnit,
} from "@/api/generated";
import {
  createPropertyMaintenancePlanMutation,
  listPropertyMaintenancePlansQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
  updatePropertyMaintenancePlanMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { zMaintenancePlanRequest } from "@/api/generated/zod.gen";
import {
  handleProblem,
  mapProblemToFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { AreaPicker } from "@/components/property/area-picker";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useHousehold } from "@/lib/household-context";
import { MAINTENANCE_RECURRENCE_UNIT_OPTIONS } from "@/lib/property/enums";

import { DESCRIPTION_MAX, TITLE_MAX } from "./constants";

export function MaintenancePlanForm({
  plan,
  activeOnly,
  horizonDays,
  onSuccess,
  onCancel,
}: {
  plan?: MaintenancePlanResponse;
  activeOnly: boolean;
  horizonDays: number;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("property.maintenance.form");
  const tu = useTranslations("property.enums.recurrenceUnit");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const isEdit = Boolean(plan);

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

  const handleError = (error: unknown) => {
    const problem = error as unknown as ProblemDetails;
    const errors = mapProblemToFieldErrors(problem);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    handleProblem(problem);
  };

  const createMutation = useMutation({
    ...createPropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("createdToast"));
      onSuccess();
    },
    onError: handleError,
  });
  const updateMutation = useMutation({
    ...updatePropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("updatedToast"));
      onSuccess();
    },
    onError: handleError,
  });
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm({
    defaultValues: {
      title: plan?.title ?? "",
      description: plan?.description ?? "",
      areaId: plan?.areaId ?? null,
      recurrenceInterval: String(plan?.recurrenceInterval ?? "1"),
      recurrenceUnit: (plan?.recurrenceUnit ??
        "Month") as MaintenanceRecurrenceUnit,
      anchorDate: plan?.anchorDate ?? "",
      leadTimeDays: String(plan?.leadTimeDays ?? "0"),
    },
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      if (!value.title.trim()) {
        setFieldErrors({ title: t("required") });
        return;
      }
      if (!value.anchorDate) {
        setFieldErrors({ anchorDate: t("required") });
        return;
      }
      const interval = Number.parseInt(value.recurrenceInterval, 10);
      const leadTime = Number.parseInt(value.leadTimeDays, 10);
      if (!Number.isFinite(interval) || interval < 1) {
        setFieldErrors({ recurrenceInterval: t("positiveNumber") });
        return;
      }
      if (!Number.isFinite(leadTime) || leadTime < 0) {
        setFieldErrors({ leadTimeDays: t("nonNegativeNumber") });
        return;
      }

      const parsed = zMaintenancePlanRequest.safeParse({
        householdId,
        title: value.title.trim(),
        description: value.description.trim() || null,
        areaId: value.areaId,
        recurrenceUnit: value.recurrenceUnit,
        recurrenceInterval: interval,
        anchorDate: value.anchorDate,
        leadTimeDays: leadTime,
      });
      if (!parsed.success) {
        setFieldErrors({ title: t("invalidField") });
        return;
      }
      if (isEdit && plan) {
        await updateMutation.mutateAsync({
          path: { planId: plan.planId },
          body: parsed.data,
        });
      } else {
        await createMutation.mutateAsync({ body: parsed.data });
      }
    },
  });

  return (
    <div className="grid gap-5">
      <FieldGroup>
        <form.Field name="title">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.title)}>
              <FieldLabel htmlFor={field.name}>{t("title.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  maxLength={TITLE_MAX}
                  value={field.state.value}
                  placeholder={t("title.placeholder")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.title)}
                />
                <FieldError>{fieldErrors.title}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>
        <form.Field name="areaId">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.areaId)}>
              <FieldLabel htmlFor={field.name}>{t("area.label")}</FieldLabel>
              <FieldContent>
                <AreaPicker
                  id={field.name}
                  value={field.state.value}
                  onChange={field.handleChange}
                  selectedAreaName={plan?.areaName}
                  ariaInvalid={Boolean(fieldErrors.areaId)}
                />
                <FieldError>{fieldErrors.areaId}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>
        <form.Field name="description">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.description)}>
              <FieldLabel htmlFor={field.name}>
                {t("description.label")}
              </FieldLabel>
              <FieldContent>
                <Textarea
                  id={field.name}
                  maxLength={DESCRIPTION_MAX}
                  value={field.state.value}
                  placeholder={t("description.placeholder")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.description)}
                />
                <FieldError>{fieldErrors.description}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field name="recurrenceInterval">
            {(field) => (
              <Field data-invalid={Boolean(fieldErrors.recurrenceInterval)}>
                <FieldLabel htmlFor={field.name}>
                  {t("recurrenceInterval.label")}
                </FieldLabel>
                <FieldContent>
                  <Input
                    id={field.name}
                    type="number"
                    min={1}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.recurrenceInterval)}
                  />
                  <FieldError>{fieldErrors.recurrenceInterval}</FieldError>
                </FieldContent>
              </Field>
            )}
          </form.Field>
          <form.Field name="recurrenceUnit">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>
                  {t("recurrenceUnit.label")}
                </FieldLabel>
                <FieldContent>
                  <Select
                    value={field.state.value}
                    onValueChange={(value) => {
                      if (value)
                        field.handleChange(value as MaintenanceRecurrenceUnit);
                    }}
                  >
                    <SelectTrigger id={field.name}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MAINTENANCE_RECURRENCE_UNIT_OPTIONS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {tu(unit)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FieldContent>
              </Field>
            )}
          </form.Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field name="anchorDate">
            {(field) => (
              <Field data-invalid={Boolean(fieldErrors.anchorDate)}>
                <FieldLabel htmlFor={field.name}>
                  {t("anchorDate.label")}
                </FieldLabel>
                <FieldContent>
                  <Input
                    id={field.name}
                    type="date"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.anchorDate)}
                  />
                  <FieldError>{fieldErrors.anchorDate}</FieldError>
                </FieldContent>
              </Field>
            )}
          </form.Field>
          <form.Field name="leadTimeDays">
            {(field) => (
              <Field data-invalid={Boolean(fieldErrors.leadTimeDays)}>
                <FieldLabel htmlFor={field.name}>
                  {t("leadTimeDays.label")}
                </FieldLabel>
                <FieldContent>
                  <Input
                    id={field.name}
                    type="number"
                    min={0}
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.leadTimeDays)}
                  />
                  <FieldError>{fieldErrors.leadTimeDays}</FieldError>
                </FieldContent>
              </Field>
            )}
          </form.Field>
        </div>
      </FieldGroup>
      <div className="flex gap-2">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="button"
              disabled={isSubmitting || isPending}
              onClick={() => void form.handleSubmit()}
            >
              {isSubmitting || isPending
                ? t("submitting")
                : isEdit
                  ? t("submitEdit")
                  : t("submitCreate")}
            </Button>
          )}
        </form.Subscribe>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
