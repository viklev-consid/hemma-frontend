"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { IssueResponse, PropertyIssueSeverity } from "@/api/generated";
import {
  getPropertyIssueQueryKey,
  listPropertyIssuesQueryKey,
  reportPropertyIssueMutation,
  updatePropertyIssueMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { zIssueRequest } from "@/api/generated/zod.gen";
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
import { PROPERTY_ISSUE_SEVERITY_OPTIONS } from "@/lib/property/enums";

// Field limits (Property plan §1.11) — enforced in the UI; the backend returns
// 422 for anything longer, mapped through the ProblemDetails handler.
const TITLE_MAX = 160;
const DESCRIPTION_MAX = 2000;
const NOTES_MAX = 4000;

type IssueFormProps = {
  /** Present → edit mode (prefilled, PUT). Absent → create mode (POST report). */
  issue?: IssueResponse;
  onSuccess?: (issue: IssueResponse) => void;
  onCancel?: () => void;
};

export function IssueForm({ issue, onSuccess, onCancel }: IssueFormProps) {
  const t = useTranslations("property.issues.form");
  const tv = useTranslations("property.enums.issueSeverity");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const isEdit = Boolean(issue);

  // Report (create) and update have incompatible `Options` shapes (update needs
  // a `path`), so they can't share one `useMutation`. Declare both
  // unconditionally with shared handlers, and fire the matching one on submit.
  const handleSuccess = async (data: IssueResponse) => {
    await queryClient.invalidateQueries({
      queryKey: listPropertyIssuesQueryKey({ query: { householdId } }),
    });
    if (issue) {
      await queryClient.invalidateQueries({
        queryKey: getPropertyIssueQueryKey({
          path: { issueId: issue.issueId },
          query: { householdId },
        }),
      });
    }
    toast.success(isEdit ? t("updatedToast") : t("createdToast"));
    if (!isEdit) form.reset();
    onSuccess?.(data);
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

  const reportMutation = useMutation({
    ...reportPropertyIssueMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const updateMutation = useMutation({
    ...updatePropertyIssueMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const isPending = reportMutation.isPending || updateMutation.isPending;

  const form = useForm({
    defaultValues: {
      title: issue?.title ?? "",
      // Defaults to "Medium" when unset so the required IssueRequest.severity
      // field is always sent.
      severity: (issue?.severity ?? "Medium") as PropertyIssueSeverity,
      areaId: issue?.areaId ?? null,
      description: issue?.description ?? "",
      dueDate: issue?.dueDate ?? "",
      notes: issue?.notes ?? "",
    },
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      const title = value.title.trim();
      if (!title) {
        setFieldErrors({ title: t("title.label") });
        return;
      }

      const parsed = zIssueRequest.safeParse({
        householdId,
        title,
        severity: value.severity,
        areaId: value.areaId,
        description: value.description.trim() || null,
        dueDate: value.dueDate || null,
        notes: value.notes.trim() || null,
      });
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

      if (isEdit && issue) {
        await updateMutation.mutateAsync({
          path: { issueId: issue.issueId },
          body: parsed.data,
        });
      } else {
        await reportMutation.mutateAsync({ body: parsed.data });
      }
    },
  });

  return (
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="title">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.title)}>
              <FieldLabel htmlFor={field.name}>{t("title.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  type="text"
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

        <form.Field name="severity">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t("severity.label")}
              </FieldLabel>
              <FieldContent>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    if (value)
                      field.handleChange(value as PropertyIssueSeverity);
                  }}
                >
                  <SelectTrigger id={field.name}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROPERTY_ISSUE_SEVERITY_OPTIONS.map((severity) => (
                      <SelectItem key={severity} value={severity}>
                        {tv(severity)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                  selectedAreaName={issue?.areaName}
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

        <form.Field name="dueDate">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.dueDate)}>
              <FieldLabel htmlFor={field.name}>{t("dueDate.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  type="date"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.dueDate)}
                />
                <FieldError>{fieldErrors.dueDate}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="notes">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.notes)}>
              <FieldLabel htmlFor={field.name}>{t("notes.label")}</FieldLabel>
              <FieldContent>
                <Textarea
                  id={field.name}
                  maxLength={NOTES_MAX}
                  value={field.state.value}
                  placeholder={t("notes.placeholder")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.notes)}
                />
                <FieldError>{fieldErrors.notes}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>
      </FieldGroup>

      <div className="flex gap-2">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting || isPending}>
              {isSubmitting || isPending
                ? t("submitting")
                : isEdit
                  ? t("submitEdit")
                  : t("submitCreate")}
            </Button>
          )}
        </form.Subscribe>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
