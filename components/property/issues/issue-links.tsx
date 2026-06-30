"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { IssueResponse } from "@/api/generated";
import { handleProblem, type ProblemDetails } from "@/api/problems";
import {
  linkPropertyIssueToMaintenanceOccurrenceMutation,
  linkPropertyIssueToMaintenancePlanMutation,
  listPropertyMaintenancePlansOptions,
  listPropertyMaintenancePlansQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesOptions,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
  unlinkPropertyIssueMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";

type IssueLinksProps = {
  issue: IssueResponse;
  householdSlug: string;
  canWrite: boolean;
  /** Invalidate/refetch the owning issue after a link/unlink (§Phase 10). */
  onChanged: () => void | Promise<void>;
};

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/**
 * Issue ↔ maintenance links (§Phase 10). Shows the issue's linked project /
 * maintenance plan / maintenance occurrence and — when the caller can write —
 * lets them link a plan or occurrence and unlink existing maintenance links.
 * Plan/occurrence titles are resolved from the household's catalog lists, which
 * are only fetched when there's something to show or link.
 */
export function IssueLinks({
  issue,
  householdSlug,
  canWrite,
  onChanged,
}: IssueLinksProps) {
  const t = useTranslations("property.issues.links");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [planId, setPlanId] = useState("");
  const [occurrenceId, setOccurrenceId] = useState("");

  const hasMaintenanceLink =
    Boolean(issue.linkedMaintenancePlanId) ||
    Boolean(issue.linkedMaintenanceOccurrenceId);
  const needsCatalog = canWrite || hasMaintenanceLink;

  const { data: plansData } = useQuery({
    ...listPropertyMaintenancePlansOptions({ query: { householdId } }),
    enabled: needsCatalog,
  });
  const { data: occurrencesData } = useQuery({
    ...listPropertyUpcomingMaintenanceOccurrencesOptions({
      query: { householdId },
    }),
    enabled: needsCatalog,
  });
  const plans = plansData?.plans ?? [];
  const occurrences = occurrencesData?.occurrences ?? [];

  const linkedPlan = plans.find(
    (plan) => plan.planId === issue.linkedMaintenancePlanId,
  );
  const linkedOccurrence = occurrences.find(
    (occ) => occ.occurrenceId === issue.linkedMaintenanceOccurrenceId,
  );

  const onSettled = async () => {
    // The link/unlink also flips the maintenance plan/occurrence's back-
    // reference to this issue, so refresh those catalogs alongside the issue.
    await Promise.all([
      onChanged(),
      queryClient.invalidateQueries({
        queryKey: listPropertyMaintenancePlansQueryKey({
          query: { householdId },
        }),
      }),
      queryClient.invalidateQueries({
        queryKey: listPropertyUpcomingMaintenanceOccurrencesQueryKey({
          query: { householdId },
        }),
      }),
    ]);
    setPlanId("");
    setOccurrenceId("");
  };

  const linkPlanMutation = useMutation({
    ...linkPropertyIssueToMaintenancePlanMutation(),
    onSuccess: async () => {
      await onSettled();
      toast.success(t("linkedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const linkOccurrenceMutation = useMutation({
    ...linkPropertyIssueToMaintenanceOccurrenceMutation(),
    onSuccess: async () => {
      await onSettled();
      toast.success(t("linkedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const unlinkMutation = useMutation({
    ...unlinkPropertyIssueMutation(),
    onSuccess: async () => {
      await onSettled();
      toast.success(t("unlinkedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const isPending =
    linkPlanMutation.isPending ||
    linkOccurrenceMutation.isPending ||
    unlinkMutation.isPending;

  const hasAnyLink = Boolean(issue.linkedProjectId) || hasMaintenanceLink;

  return (
    <section className="grid gap-3 border p-4">
      <div className="grid gap-1">
        <h2 className="text-sm font-semibold">{t("title")}</h2>
        <p className="text-xs text-muted-foreground">{t("description")}</p>
      </div>

      {hasAnyLink ? (
        <dl className="grid gap-4 sm:grid-cols-3">
          {issue.linkedProjectId ? (
            <Detail label={t("linkedProject")}>
              <Link
                href={`/app/h/${householdSlug}/property/projects/${issue.linkedProjectId}`}
                className="underline hover:text-foreground"
              >
                {t("viewProject")}
              </Link>
            </Detail>
          ) : null}
          {issue.linkedMaintenancePlanId ? (
            <Detail label={t("linkedPlan")}>
              {linkedPlan?.title ?? issue.linkedMaintenancePlanId}
            </Detail>
          ) : null}
          {issue.linkedMaintenanceOccurrenceId ? (
            <Detail label={t("linkedOccurrence")}>
              {linkedOccurrence
                ? `${linkedOccurrence.planTitle} · ${formatDateOnly(linkedOccurrence.dueDate)}`
                : issue.linkedMaintenanceOccurrenceId}
            </Detail>
          ) : null}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}

      {canWrite ? (
        <div className="grid gap-4 border-t pt-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="issue-link-plan">{t("plan.label")}</FieldLabel>
            <FieldContent className="flex-row gap-2">
              <Select
                value={planId}
                onValueChange={(value) => setPlanId(value ?? "")}
                disabled={isPending || plans.length === 0}
              >
                <SelectTrigger id="issue-link-plan" className="w-full">
                  <SelectValue placeholder={t("plan.placeholder")} />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.planId} value={plan.planId}>
                      {plan.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                disabled={isPending || !planId}
                onClick={() =>
                  linkPlanMutation.mutate({
                    path: { issueId: issue.issueId },
                    body: { householdId, targetId: planId },
                  })
                }
              >
                {linkPlanMutation.isPending ? t("saving") : t("save")}
              </Button>
            </FieldContent>
            {plans.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("noPlans")}</p>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="issue-link-occurrence">
              {t("occurrence.label")}
            </FieldLabel>
            <FieldContent className="flex-row gap-2">
              <Select
                value={occurrenceId}
                onValueChange={(value) => setOccurrenceId(value ?? "")}
                disabled={isPending || occurrences.length === 0}
              >
                <SelectTrigger id="issue-link-occurrence" className="w-full">
                  <SelectValue placeholder={t("occurrence.placeholder")} />
                </SelectTrigger>
                <SelectContent>
                  {occurrences.map((occ) => (
                    <SelectItem key={occ.occurrenceId} value={occ.occurrenceId}>
                      {`${occ.planTitle} · ${formatDateOnly(occ.dueDate)}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                disabled={isPending || !occurrenceId}
                onClick={() =>
                  linkOccurrenceMutation.mutate({
                    path: { issueId: issue.issueId },
                    body: { householdId, targetId: occurrenceId },
                  })
                }
              >
                {linkOccurrenceMutation.isPending ? t("saving") : t("save")}
              </Button>
            </FieldContent>
            {occurrences.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("noOccurrences")}
              </p>
            ) : null}
          </Field>

          {hasMaintenanceLink ? (
            <Button
              type="button"
              variant="ghost"
              className="justify-self-start"
              disabled={isPending}
              onClick={() =>
                unlinkMutation.mutate({
                  path: { issueId: issue.issueId },
                  query: { householdId },
                })
              }
            >
              {unlinkMutation.isPending ? t("unlinking") : t("unlink")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
