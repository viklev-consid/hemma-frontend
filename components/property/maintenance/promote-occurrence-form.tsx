"use client";

import { useReducer } from "react";
import { useTranslations } from "next-intl";

import type {
  ProjectPriority,
  ProjectStatus,
  UpcomingOccurrenceItem,
} from "@/api/generated";
import { zPromoteOccurrenceRequest } from "@/api/generated/zod.gen";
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
import { useHousehold } from "@/lib/household-context";
import {
  PROMOTE_DRAFT_INITIAL_STATE,
  promoteDraftReducer,
} from "@/lib/property/maintenance-dialogs";
import { PROJECT_STATUS_OPTIONS } from "@/lib/property/enums";

import { DESCRIPTION_MAX, TITLE_MAX } from "./constants";

export function PromoteOccurrenceForm({
  occurrence,
  fieldErrors,
  isPending,
  onSubmit,
  onCancel,
}: {
  occurrence: UpcomingOccurrenceItem;
  fieldErrors: Record<string, string>;
  isPending: boolean;
  onSubmit: (body: {
    householdId: string;
    name: string;
    description: string | null;
    status: ProjectStatus;
    areaId: string | null;
    priority: ProjectPriority;
    targetStartDate: string | null;
    targetEndDate: string | null;
    budgetEstimate: ReturnType<typeof toMoneyRequest> | null;
    notes: string | null;
  }) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("property.maintenance.promoteForm");
  const ts = useTranslations("property.enums.projectStatus");
  const { householdId } = useHousehold();
  const [draft, dispatchDraft] = useReducer(
    promoteDraftReducer,
    PROMOTE_DRAFT_INITIAL_STATE,
  );
  const name = draft.name ?? occurrence.planTitle;
  const areaId =
    draft.areaId !== undefined ? draft.areaId : (occurrence.areaId ?? null);
  const targetStartDate = draft.targetStartDate ?? occurrence.dueDate;

  const submit = () => {
    dispatchDraft({ type: "localErrors", localErrors: {} });
    if (!name.trim()) {
      dispatchDraft({
        type: "localErrors",
        localErrors: { name: t("required") },
      });
      return;
    }
    if (draft.budgetEstimate && !isValidMoneyAmount(draft.budgetEstimate)) {
      dispatchDraft({
        type: "localErrors",
        localErrors: { budgetEstimate: t("invalidBudget") },
      });
      return;
    }
    const parsed = zPromoteOccurrenceRequest.safeParse({
      householdId,
      name: name.trim(),
      description: draft.description.trim() || null,
      status: draft.status,
      areaId,
      // Priority isn't surfaced in the promote dialog yet (Phase 8); default to
      // "Medium" so the required PromoteOccurrenceRequest.priority is sent.
      priority: "Medium" satisfies ProjectPriority,
      targetStartDate: targetStartDate || null,
      targetEndDate: draft.targetEndDate || null,
      budgetEstimate: draft.budgetEstimate
        ? toMoneyRequest(draft.budgetEstimate)
        : null,
      notes: draft.notes.trim() || null,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      dispatchDraft({
        type: "localErrors",
        localErrors: Object.fromEntries(
          Object.entries(flat).map(([field, messages]) => [
            field,
            messages?.[0] ?? t("invalidField"),
          ]),
        ),
      });
      return;
    }
    onSubmit(parsed.data);
  };

  const errors = { ...fieldErrors, ...draft.localErrors };

  return (
    <div className="grid gap-5">
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="promote-name">{t("name.label")}</FieldLabel>
          <FieldContent>
            <Input
              id="promote-name"
              maxLength={TITLE_MAX}
              value={name}
              onChange={(event) =>
                dispatchDraft({
                  type: "field",
                  field: "name",
                  value: event.target.value,
                })
              }
              aria-invalid={Boolean(errors.name)}
            />
            <FieldError>{errors.name}</FieldError>
          </FieldContent>
        </Field>
        <Field data-invalid={Boolean(errors.status)}>
          <FieldLabel htmlFor="promote-status">{t("status.label")}</FieldLabel>
          <FieldContent>
            <Select
              value={draft.status}
              onValueChange={(value) => {
                if (value) {
                  dispatchDraft({
                    type: "status",
                    status: value as ProjectStatus,
                  });
                }
              }}
            >
              <SelectTrigger id="promote-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {ts(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.status}</FieldError>
          </FieldContent>
        </Field>
        <Field data-invalid={Boolean(errors.areaId)}>
          <FieldLabel htmlFor="promote-area">{t("area.label")}</FieldLabel>
          <FieldContent>
            <AreaPicker
              id="promote-area"
              value={areaId}
              onChange={(next) =>
                dispatchDraft({ type: "areaId", areaId: next })
              }
              selectedAreaName={occurrence.areaName}
              ariaInvalid={Boolean(errors.areaId)}
            />
            <FieldError>{errors.areaId}</FieldError>
          </FieldContent>
        </Field>
        <Field data-invalid={Boolean(errors.description)}>
          <FieldLabel htmlFor="promote-description">
            {t("description.label")}
          </FieldLabel>
          <FieldContent>
            <Textarea
              id="promote-description"
              maxLength={DESCRIPTION_MAX}
              value={draft.description}
              onChange={(event) =>
                dispatchDraft({
                  type: "field",
                  field: "description",
                  value: event.target.value,
                })
              }
              aria-invalid={Boolean(errors.description)}
            />
            <FieldError>{errors.description}</FieldError>
          </FieldContent>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors.targetStartDate)}>
            <FieldLabel htmlFor="promote-start">
              {t("targetStart.label")}
            </FieldLabel>
            <FieldContent>
              <Input
                id="promote-start"
                type="date"
                value={targetStartDate}
                onChange={(event) =>
                  dispatchDraft({
                    type: "field",
                    field: "targetStartDate",
                    value: event.target.value,
                  })
                }
                aria-invalid={Boolean(errors.targetStartDate)}
              />
              <FieldError>{errors.targetStartDate}</FieldError>
            </FieldContent>
          </Field>
          <Field data-invalid={Boolean(errors.targetEndDate)}>
            <FieldLabel htmlFor="promote-end">
              {t("targetEnd.label")}
            </FieldLabel>
            <FieldContent>
              <Input
                id="promote-end"
                type="date"
                value={draft.targetEndDate}
                onChange={(event) =>
                  dispatchDraft({
                    type: "field",
                    field: "targetEndDate",
                    value: event.target.value,
                  })
                }
                aria-invalid={Boolean(errors.targetEndDate)}
              />
              <FieldError>{errors.targetEndDate}</FieldError>
            </FieldContent>
          </Field>
        </div>
        <Field data-invalid={Boolean(errors.budgetEstimate)}>
          <FieldLabel htmlFor="promote-budget">
            {t("budgetEstimate.label")}
          </FieldLabel>
          <FieldContent>
            <MoneyInput
              id="promote-budget"
              value={draft.budgetEstimate}
              onValueChange={(value) =>
                dispatchDraft({
                  type: "field",
                  field: "budgetEstimate",
                  value,
                })
              }
              aria-invalid={Boolean(errors.budgetEstimate)}
            />
            <FieldError>{errors.budgetEstimate}</FieldError>
          </FieldContent>
        </Field>
        <Field data-invalid={Boolean(errors.notes)}>
          <FieldLabel htmlFor="promote-notes">{t("notes.label")}</FieldLabel>
          <FieldContent>
            <Textarea
              id="promote-notes"
              maxLength={4000}
              value={draft.notes}
              onChange={(event) =>
                dispatchDraft({
                  type: "field",
                  field: "notes",
                  value: event.target.value,
                })
              }
              aria-invalid={Boolean(errors.notes)}
            />
            <FieldError>{errors.notes}</FieldError>
          </FieldContent>
        </Field>
      </FieldGroup>
      <div className="flex gap-2">
        <Button type="button" disabled={isPending} onClick={submit}>
          {isPending ? t("saving") : t("submit")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
