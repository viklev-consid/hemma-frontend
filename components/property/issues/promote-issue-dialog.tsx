"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import type {
  IssueResponse,
  ProjectPriority,
  PromoteIssueToProjectResponse,
} from "@/api/generated";
import { promotePropertyIssueToProjectMutation } from "@/api/generated/@tanstack/react-query.gen";
import { zPromoteIssueToProjectRequest } from "@/api/generated/zod.gen";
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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { PROJECT_PRIORITY_OPTIONS } from "@/lib/property/enums";

type PromoteIssueDialogProps = {
  issue: IssueResponse;
  onPromoted: (response: PromoteIssueToProjectResponse) => void;
};

/**
 * Promote an issue to a renovation project (§Phase 10). The promote response
 * carries both the updated issue and the new project in one payload, so the
 * caller seeds caches and navigates without an extra GET. `priority` is
 * required (defaults to "Medium"); the new project's other fields are seeded
 * from the issue.
 */
export function PromoteIssueDialog({
  issue,
  onPromoted,
}: PromoteIssueDialogProps) {
  const t = useTranslations("property.issues.promote");
  const tp = useTranslations("property.enums.projectPriority");
  const { householdId } = useHousehold();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(issue.title);
  const [priority, setPriority] = useState<ProjectPriority>("Medium");
  const [description, setDescription] = useState(issue.description ?? "");
  const [notes, setNotes] = useState(issue.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    ...promotePropertyIssueToProjectMutation(),
    onSuccess: (response) => {
      setOpen(false);
      onPromoted(response);
    },
    onError: (error) => {
      const problem = error as unknown as ProblemDetails;
      const errors = mapProblemToFieldErrors(problem);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return;
      }
      handleProblem(problem);
    },
  });

  // Re-seed the form from the issue each time the dialog opens.
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setName(issue.title);
      setPriority("Medium");
      setDescription(issue.description ?? "");
      setNotes(issue.notes ?? "");
      setFieldErrors({});
    }
  };

  const submit = () => {
    setFieldErrors({});
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFieldErrors({ name: t("required") });
      return;
    }

    const parsed = zPromoteIssueToProjectRequest.safeParse({
      householdId,
      name: trimmedName,
      description: description.trim() || null,
      // Promoted issues become an in-progress project. `status` is a free string
      // on the backend; send a valid ProjectStatus value.
      status: "Active",
      areaId: issue.areaId,
      priority,
      targetStartDate: null,
      targetEndDate: null,
      budgetEstimate: null,
      notes: notes.trim() || null,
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

    mutation.mutate({
      path: { issueId: issue.issueId },
      body: parsed.data,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={
          <Button variant="outline" className="justify-self-start">
            {t("trigger")}
          </Button>
        }
      />
      <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <FieldGroup>
            <Field data-invalid={Boolean(fieldErrors.name)}>
              <FieldLabel htmlFor="promote-issue-name">
                {t("name.label")}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="promote-issue-name"
                  type="text"
                  maxLength={160}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.name)}
                />
                <FieldError>{fieldErrors.name}</FieldError>
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel htmlFor="promote-issue-priority">
                {t("priority.label")}
              </FieldLabel>
              <FieldContent>
                <Select
                  value={priority}
                  onValueChange={(value) => {
                    if (value) setPriority(value as ProjectPriority);
                  }}
                >
                  <SelectTrigger id="promote-issue-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_PRIORITY_OPTIONS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {tp(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>

            <Field data-invalid={Boolean(fieldErrors.description)}>
              <FieldLabel htmlFor="promote-issue-description">
                {t("description_field.label")}
              </FieldLabel>
              <FieldContent>
                <Textarea
                  id="promote-issue-description"
                  maxLength={2000}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.description)}
                />
                <FieldError>{fieldErrors.description}</FieldError>
              </FieldContent>
            </Field>

            <Field data-invalid={Boolean(fieldErrors.notes)}>
              <FieldLabel htmlFor="promote-issue-notes">
                {t("notes.label")}
              </FieldLabel>
              <FieldContent>
                <Textarea
                  id="promote-issue-notes"
                  maxLength={4000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.notes)}
                />
                <FieldError>{fieldErrors.notes}</FieldError>
              </FieldContent>
            </Field>
          </FieldGroup>

          <div className="flex gap-2">
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? t("saving") : t("submit")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
