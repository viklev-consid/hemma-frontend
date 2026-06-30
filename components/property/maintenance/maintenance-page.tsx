"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";

import type { SuggestedHistoryEntryResponse } from "@/api/generated";
import {
  listPropertyMaintenancePlansOptions,
  listPropertyUpcomingMaintenanceOccurrencesOptions,
} from "@/api/generated/@tanstack/react-query.gen";
import { TagFilter } from "@/components/property/tag-filter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";
import { groupOccurrencesByReminderDate } from "@/lib/property/maintenance";
import { maintenanceFilterParsers } from "@/lib/property/maintenance-filters";
import { tagIdsFilterParam } from "@/lib/property/tags";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";
import { useFocusTarget } from "@/lib/property/use-focus-target";

import { Section } from "./layout";
import { MaintenancePlanCard } from "./maintenance-plan-card";
import { MaintenancePlanForm } from "./maintenance-plan-form";
import { OccurrenceRow } from "./occurrence-row";
import { SuggestedHistoryPrompt } from "./suggested-history-prompt";

export function MaintenancePage() {
  const t = useTranslations("property.maintenance");
  const { householdId, slug } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);
  const [activeOnly, setActiveOnly] = useState(true);
  const [horizonDays, setHorizonDays] = useState("30");
  const [createOpen, setCreateOpen] = useState(false);
  const [suggestedHistoryDraft, setSuggestedHistoryDraft] =
    useState<SuggestedHistoryEntryResponse | null>(null);
  const [filters, setFilters] = useQueryStates(maintenanceFilterParsers);
  const tagIds = tagIdsFilterParam(filters.tagIds);

  // Clamp to the same [1, 365] range the number input enforces, so a typed-in
  // value past the `max` (e.g. 9999) can't reach the backend query.
  const horizon = Math.min(
    365,
    Math.max(1, Number.parseInt(horizonDays, 10) || 30),
  );
  const { data: plansData, isLoading: plansLoading } = useQuery(
    listPropertyMaintenancePlansOptions({
      query: { householdId, activeOnly, tagIds },
    }),
  );
  const { data: occurrencesData, isLoading: occurrencesLoading } = useQuery(
    listPropertyUpcomingMaintenanceOccurrencesOptions({
      query: { householdId, horizonDays: horizon },
    }),
  );

  const plans = plansData?.plans ?? [];
  const occurrenceGroups = useMemo(
    () => groupOccurrencesByReminderDate(occurrencesData?.occurrences ?? []),
    [occurrencesData],
  );

  // Deep-link focus (§ Phase 12): a notification can target a plan or an
  // occurrence; scroll to and flash the row once its list has loaded.
  const { highlightedId: highlightedPlan } = useFocusTarget(
    "plan",
    !plansLoading,
  );
  const { highlightedId: highlightedOccurrence } = useFocusTarget(
    "occurrence",
    !occurrencesLoading,
  );

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-lg font-semibold">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {canWrite ? (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <PlusIcon />
            {t("new")}
          </Button>
        ) : null}
      </header>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("form.createTitle")}</DialogTitle>
            <DialogDescription>{t("form.help")}</DialogDescription>
          </DialogHeader>
          <MaintenancePlanForm
            activeOnly={activeOnly}
            horizonDays={horizon}
            onCancel={() => setCreateOpen(false)}
            onSuccess={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {suggestedHistoryDraft ? (
        <SuggestedHistoryPrompt
          draft={suggestedHistoryDraft}
          householdId={householdId}
          onDismiss={() => setSuggestedHistoryDraft(null)}
        />
      ) : null}

      <Section title={t("plans.title")} description={t("plans.description")}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch
              id="active-only"
              size="sm"
              checked={activeOnly}
              onCheckedChange={(checked) => setActiveOnly(checked === true)}
            />
            <label
              htmlFor="active-only"
              className="text-xs text-muted-foreground"
            >
              {t("plans.activeOnly")}
            </label>
          </div>
          <Field className="w-full max-w-xs">
            <FieldLabel htmlFor="maintenance-tags-filter">
              {t("plans.tagsFilter")}
            </FieldLabel>
            <FieldContent>
              <TagFilter
                id="maintenance-tags-filter"
                value={filters.tagIds}
                onValueChange={(next) => void setFilters({ tagIds: next })}
              />
            </FieldContent>
          </Field>
        </div>

        {plansLoading ? (
          <p className="text-sm text-muted-foreground">{t("plans.loading")}</p>
        ) : plans.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t("plans.empty.title")}</EmptyTitle>
              <EmptyDescription>
                {t("plans.empty.description")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="grid gap-3">
            {plans.map((plan) => (
              <MaintenancePlanCard
                key={plan.planId}
                plan={plan}
                activeOnly={activeOnly}
                horizonDays={horizon}
                canWrite={canWrite}
                highlighted={highlightedPlan === plan.planId}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section
        title={t("occurrences.title")}
        description={t("occurrences.description")}
      >
        <Field className="max-w-40">
          <FieldLabel htmlFor="horizon-days">
            {t("occurrences.horizon")}
          </FieldLabel>
          <FieldContent>
            <Input
              id="horizon-days"
              type="number"
              min={1}
              max={365}
              value={horizonDays}
              onChange={(event) => setHorizonDays(event.target.value)}
            />
          </FieldContent>
        </Field>

        {occurrencesLoading ? (
          <p className="text-sm text-muted-foreground">
            {t("occurrences.loading")}
          </p>
        ) : occurrenceGroups.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t("occurrences.empty.title")}</EmptyTitle>
              <EmptyDescription>
                {t("occurrences.empty.description")}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4">
            {occurrenceGroups.map((group) => (
              <div key={group.reminderDate} className="grid gap-2">
                <h3 className="text-xs font-medium text-muted-foreground">
                  {t("occurrences.reminderGroup", {
                    date: formatDateOnly(group.reminderDate),
                  })}
                </h3>
                <ul className="grid gap-2">
                  {group.occurrences.map((occurrence) => (
                    <OccurrenceRow
                      key={occurrence.occurrenceId}
                      occurrence={occurrence}
                      horizonDays={horizon}
                      householdSlug={slug}
                      canWrite={canWrite}
                      highlighted={
                        highlightedOccurrence === occurrence.occurrenceId
                      }
                      onSuggestedHistory={setSuggestedHistoryDraft}
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
