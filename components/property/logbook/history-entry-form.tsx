"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type {
  HistoryEntryResponse,
  SuggestedHistoryEntryResponse,
} from "@/api/generated";
import {
  createPropertyHistoryEntryMutation,
  listPropertyHistoryQueryKey,
  updatePropertyHistoryEntryMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { zHistoryEntryRequest } from "@/api/generated/zod.gen";
import {
  handleProblem,
  mapProblemToFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { MoneyInput } from "@/components/economy/money";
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
import { isValidMoneyAmount, toMoneyRequest } from "@/lib/economy/money";
import { HISTORY_ENTRY_TYPE_OPTIONS } from "@/lib/property/enums";
import {
  EMPTY_HISTORY_ENTRY_VALUES,
  historyEntryValuesFromEntry,
  historyEntryValuesFromSuggestion,
  normalizeHistorySourceFields,
  validateHistorySourceFields,
  type HistoryEntryFormMode,
  type HistoryEntryFormValues,
} from "@/lib/property/logbook";

const TITLE_MAX = 160;

type HistoryEntryFormProps = {
  householdId: string;
  mode: HistoryEntryFormMode;
  entry?: HistoryEntryResponse;
  initialValues?: SuggestedHistoryEntryResponse;
  onCancel?: () => void;
  onSuccess?: () => void;
};

function defaultValuesFor({
  entry,
  initialValues,
}: Pick<HistoryEntryFormProps, "entry" | "initialValues">) {
  if (entry) return historyEntryValuesFromEntry(entry);
  if (initialValues) return historyEntryValuesFromSuggestion(initialValues);
  return EMPTY_HISTORY_ENTRY_VALUES;
}

export function HistoryEntryForm({
  householdId,
  mode,
  entry,
  initialValues,
  onCancel,
  onSuccess,
}: HistoryEntryFormProps) {
  const t = useTranslations("property.logbook.form");
  const typeT = useTranslations("property.enums.historyType");
  const queryClient = useQueryClient();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const createMutation = useMutation(createPropertyHistoryEntryMutation());
  const updateMutation = useMutation(updatePropertyHistoryEntryMutation());
  const isPending = createMutation.isPending || updateMutation.isPending;
  const suggestionPhotoRefs = initialValues?.photoRefs ?? [];

  const form = useForm({
    defaultValues: defaultValuesFor({ entry, initialValues }),
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      const sourceErrors = validateHistorySourceFields(value);
      if (Object.keys(sourceErrors).length > 0) {
        setFieldErrors(sourceErrors);
        return;
      }
      if (value.cost.trim() && !isValidMoneyAmount(value.cost)) {
        setFieldErrors({ cost: t("cost.invalid") });
        return;
      }

      // photoRefs on create are the refs copied from a suggestion; on edit they
      // are the entry's existing photos, sent back so the full-replace update
      // doesn't drop them (a missing photoRefs fails the schema and would wipe
      // attachments server-side).
      const photoRefs = (
        mode === "create" ? suggestionPhotoRefs : (entry?.photos ?? [])
      ).map(({ container, key }) => ({ container, key }));
      const body = {
        householdId,
        date: value.date,
        title: value.title.trim(),
        areaId: value.areaId,
        cost: value.cost.trim() ? toMoneyRequest(value.cost) : null,
        type: value.type,
        ...normalizeHistorySourceFields(value),
        photoRefs,
      };
      // Validate both create and update with the same schema, surfacing
      // per-field errors instead of pinning everything to `title`.
      const parsed = zHistoryEntryRequest.safeParse(body);
      if (!parsed.success) {
        const flat = parsed.error.flatten().fieldErrors;
        setFieldErrors(
          Object.fromEntries(
            Object.entries(flat).map(([field, messages]) => [
              field,
              messages?.[0] ?? t("invalidField"),
            ]),
          ),
        );
        return;
      }

      try {
        if (mode === "create") {
          await createMutation.mutateAsync({ body: parsed.data });
          toast.success(t("createdToast"));
        } else if (entry) {
          await updateMutation.mutateAsync({
            path: { historyEntryId: entry.historyEntryId },
            body: parsed.data,
          });
          toast.success(t("updatedToast"));
        }
        await queryClient.invalidateQueries({
          queryKey: listPropertyHistoryQueryKey({
            query: { householdId },
          }).slice(0, 1),
        });
        onSuccess?.();
      } catch (error) {
        const problem = error as unknown as ProblemDetails;
        const errors = mapProblemToFieldErrors(problem);
        if (Object.keys(errors).length > 0) {
          setFieldErrors(errors);
          return;
        }
        handleProblem(problem);
      }
    },
  });

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="date">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.date)}>
              <FieldLabel htmlFor={field.name}>{t("date.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  type="date"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.date)}
                  required
                />
                <FieldError>{fieldErrors.date}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="title">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.title)}>
              <FieldLabel htmlFor={field.name}>{t("title.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  maxLength={TITLE_MAX}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.title)}
                  required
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
                  selectedAreaName={entry?.areaName}
                  ariaInvalid={Boolean(fieldErrors.areaId)}
                />
                <FieldError>{fieldErrors.areaId}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="cost">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.cost)}>
              <FieldLabel htmlFor={field.name}>{t("cost.label")}</FieldLabel>
              <FieldContent>
                <MoneyInput
                  id={field.name}
                  value={field.state.value}
                  onValueChange={field.handleChange}
                  aria-invalid={Boolean(fieldErrors.cost)}
                />
                <FieldError>{fieldErrors.cost}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="type">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.type)}>
              <FieldLabel>{t("type.label")}</FieldLabel>
              <FieldContent>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    const nextType = value as HistoryEntryFormValues["type"];
                    field.handleChange(nextType);
                    if (nextType === "Manual") {
                      form.setFieldValue("sourceProjectId", "");
                      form.setFieldValue("sourceMaintenanceOccurrenceId", "");
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(value) =>
                        typeT(value as HistoryEntryFormValues["type"])
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {HISTORY_ENTRY_TYPE_OPTIONS.map((type) => (
                      <SelectItem key={type} value={type}>
                        {typeT(type)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{fieldErrors.type}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.values.type}>
          {(type) =>
            type === "Manual" ? null : type === "Project" ? (
              <form.Field name="sourceProjectId">
                {(field) => (
                  <Field data-invalid={Boolean(fieldErrors.sourceProjectId)}>
                    <FieldLabel htmlFor={field.name}>
                      {t("sourceProjectId.label")}
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id={field.name}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        aria-invalid={Boolean(fieldErrors.sourceProjectId)}
                      />
                      <FieldError>{fieldErrors.sourceProjectId}</FieldError>
                    </FieldContent>
                  </Field>
                )}
              </form.Field>
            ) : (
              <form.Field name="sourceMaintenanceOccurrenceId">
                {(field) => (
                  <Field
                    data-invalid={Boolean(
                      fieldErrors.sourceMaintenanceOccurrenceId,
                    )}
                  >
                    <FieldLabel htmlFor={field.name}>
                      {t("sourceMaintenanceOccurrenceId.label")}
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id={field.name}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        aria-invalid={Boolean(
                          fieldErrors.sourceMaintenanceOccurrenceId,
                        )}
                      />
                      <FieldError>
                        {fieldErrors.sourceMaintenanceOccurrenceId}
                      </FieldError>
                    </FieldContent>
                  </Field>
                )}
              </form.Field>
            )
          }
        </form.Subscribe>

        {mode === "create" && suggestionPhotoRefs.length > 0 ? (
          <Field>
            <FieldLabel>{t("photos.label")}</FieldLabel>
            <FieldContent>
              <Textarea
                readOnly
                value={t("photos.copyCount", {
                  count: suggestionPhotoRefs.length,
                })}
              />
            </FieldContent>
          </Field>
        ) : null}
      </FieldGroup>

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
        ) : null}
        <Button type="submit" disabled={isPending}>
          {isPending
            ? t("submitting")
            : mode === "create"
              ? t("submitCreate")
              : t("submitEdit")}
        </Button>
      </div>
    </form>
  );
}
