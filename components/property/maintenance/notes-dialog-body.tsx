"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { NOTES_MAX } from "./constants";

export function NotesDialogBody({
  notes,
  pending,
  submitLabel,
  onNotesChange,
  onCancel,
  onSubmit,
}: {
  notes: string;
  pending: boolean;
  submitLabel: string;
  onNotesChange: (notes: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const t = useTranslations("property.maintenance.occurrences");
  return (
    <div className="grid gap-4">
      <Field>
        <FieldLabel htmlFor="occurrence-notes">{t("notes")}</FieldLabel>
        <FieldContent>
          <Textarea
            id="occurrence-notes"
            maxLength={NOTES_MAX}
            value={notes}
            onChange={(event) => onNotesChange(event.target.value)}
          />
        </FieldContent>
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button type="button" disabled={pending} onClick={onSubmit}>
          {pending ? t("saving") : submitLabel}
        </Button>
      </div>
    </div>
  );
}
