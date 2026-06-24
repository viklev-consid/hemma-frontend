"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { PropertyTagResponse } from "@/api/generated";
import {
  createPropertyTagMutation,
  listPropertyTagsQueryKey,
  updatePropertyTagMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { zPropertyTagRequest } from "@/api/generated/zod.gen";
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
import { useHousehold } from "@/lib/household-context";
import { cn } from "@/lib/utils";

// Property plan §1.11 field limit.
const NAME_MAX = 160;

/** Fixed swatch palette for tag colors (CSS color strings stored on the tag). */
const TAG_COLOR_PALETTE = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
] as const;

type TagFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present → rename mode (PUT). Absent → create mode (POST). */
  tag?: PropertyTagResponse;
  /** Called with the created/updated tag so callers can auto-select it. */
  onSaved?: (tag: PropertyTagResponse) => void;
};

/**
 * Create or rename a property tag. Names are unique case-insensitive per
 * household; the backend's 409/422 surfaces as a field error via the
 * ProblemDetails mapper rather than being pre-validated client-side (§1.16).
 */
export function TagFormDialog({
  open,
  onOpenChange,
  tag,
  onSaved,
}: TagFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <TagForm
            key={tag?.tagId ?? "new"}
            tag={tag}
            onSaved={onSaved}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TagForm({
  tag,
  onSaved,
  onCancel,
}: {
  tag?: PropertyTagResponse;
  onSaved?: (tag: PropertyTagResponse) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("property.tags.form");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [color, setColor] = useState<string | null>(tag?.color ?? null);
  const isEdit = Boolean(tag);

  const handleSuccess = async (saved: PropertyTagResponse) => {
    await queryClient.invalidateQueries({
      queryKey: listPropertyTagsQueryKey({ query: { householdId } }).slice(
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
    ...createPropertyTagMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const updateMutation = useMutation({
    ...updatePropertyTagMutation(),
    onSuccess: handleSuccess,
    onError: handleError,
  });
  const isPending = createMutation.isPending || updateMutation.isPending;

  const form = useForm({
    defaultValues: {
      name: tag?.name ?? "",
    },
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      const name = value.name.trim();
      if (!name) {
        setFieldErrors({ name: t("nameRequired") });
        return;
      }
      const parsed = zPropertyTagRequest.safeParse({
        householdId,
        name,
        color,
      });
      if (!parsed.success) {
        setFieldErrors({ name: t("invalidField") });
        return;
      }
      if (isEdit && tag) {
        await updateMutation.mutateAsync({
          path: { tagId: tag.tagId },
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

        <Field>
          <FieldLabel>{t("color.label")}</FieldLabel>
          <FieldContent>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label={t("color.none")}
                aria-pressed={color === null}
                onClick={() => setColor(null)}
                className={cn(
                  "grid size-7 place-items-center rounded-full border text-muted-foreground",
                  color === null && "ring-2 ring-ring ring-offset-1",
                )}
              >
                {color === null ? <CheckIcon className="size-4" /> : null}
              </button>
              {TAG_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={t("color.swatch", { color: swatch })}
                  aria-pressed={color === swatch}
                  onClick={() => setColor(swatch)}
                  style={{ backgroundColor: swatch }}
                  className={cn(
                    "grid size-7 place-items-center rounded-full border",
                    color === swatch && "ring-2 ring-ring ring-offset-1",
                  )}
                >
                  {color === swatch ? (
                    <CheckIcon className="size-4 text-white" />
                  ) : null}
                </button>
              ))}
            </div>
          </FieldContent>
        </Field>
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
