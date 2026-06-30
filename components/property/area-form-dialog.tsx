"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { PropertyAreaResponse } from "@/api/generated";
import {
  createPropertyAreaMutation,
  listPropertyAreasQueryKey,
  updatePropertyAreaMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { zPropertyAreaRequest } from "@/api/generated/zod.gen";
import {
  handleProblem,
  mapProblemToFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useHousehold } from "@/lib/household-context";

// Property plan §1.11 field limits.
const NAME_MAX = 160;
const DESCRIPTION_MAX = 2000;

type AreaFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present → rename mode (PUT). Absent → create mode (POST). */
  area?: PropertyAreaResponse;
  /** Called with the created/updated area so callers can auto-select it. */
  onSaved?: (area: PropertyAreaResponse) => void;
};

/**
 * Create or rename a property area. Names are unique case-insensitive per
 * household; the backend's 409/422 surfaces as a field error via the
 * ProblemDetails mapper rather than being pre-validated client-side (§1.16).
 */
export function AreaFormDialog({
  open,
  onOpenChange,
  area,
  onSaved,
}: AreaFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <AreaForm
            key={area?.areaId ?? "new"}
            area={area}
            onSaved={onSaved}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AreaForm({
  area,
  onSaved,
  onCancel,
}: {
  area?: PropertyAreaResponse;
  onSaved?: (area: PropertyAreaResponse) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("property.areas.form");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const isEdit = Boolean(area);

  const handleSuccess = async (saved: PropertyAreaResponse) => {
    await queryClient.invalidateQueries({
      queryKey: listPropertyAreasQueryKey({ query: { householdId } }).slice(
        0,
        1,
      ),
    });
    toast.success(isEdit ? t("updatedToast") : t("createdToast"));
    onSaved?.(saved);
    onCancel();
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
    ...createPropertyAreaMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const updateMutation = useMutation({
    ...updatePropertyAreaMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm({
    defaultValues: {
      name: area?.name ?? "",
      description: area?.description ?? "",
    },
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      const name = value.name.trim();
      if (!name) {
        setFieldErrors({ name: t("nameRequired") });
        return;
      }
      const parsed = zPropertyAreaRequest.safeParse({
        householdId,
        name,
        description: value.description.trim() || null,
      });
      if (!parsed.success) {
        setFieldErrors({ name: t("invalidField") });
        return;
      }
      if (isEdit && area) {
        await updateMutation.mutateAsync({
          path: { areaId: area.areaId },
          body: parsed.data,
        });
      } else {
        await createMutation.mutateAsync({ body: parsed.data });
      }
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{isEdit ? t("editTitle") : t("createTitle")}</DialogTitle>
        <DialogDescription>{t("help")}</DialogDescription>
      </DialogHeader>

      <FieldGroup className="py-4">
        <form.Field name="name">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.name)}>
              <FieldLabel htmlFor={field.name}>{t("name.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  maxLength={NAME_MAX}
                  value={field.state.value}
                  placeholder={t("name.placeholder")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.name)}
                  autoFocus
                />
                <FieldError>{fieldErrors.name}</FieldError>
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
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending
            ? t("submitting")
            : isEdit
              ? t("submitEdit")
              : t("submitCreate")}
        </Button>
      </DialogFooter>
    </form>
  );
}
