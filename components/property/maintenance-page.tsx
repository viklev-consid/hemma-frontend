"use client";

import { useMemo, useReducer, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlarmClockIcon,
  BellOffIcon,
  CheckCircle2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { toast } from "sonner";

import type {
  MaintenanceOccurrenceStatus,
  MaintenancePlanResponse,
  MaintenanceRecurrenceUnit,
  ProjectPriority,
  ProjectStatus,
  SuggestedHistoryEntryResponse,
  UpcomingOccurrenceItem,
} from "@/api/generated";
import {
  clearPropertyMaintenanceOccurrenceSnoozeMutation,
  completePropertyMaintenanceOccurrenceMutation,
  createPropertyMaintenancePlanMutation,
  deactivatePropertyMaintenancePlanMutation,
  deletePropertyMaintenancePlanMutation,
  listPropertyMaintenancePlansOptions,
  listPropertyMaintenancePlansQueryKey,
  listPropertyProjectsQueryKey,
  listPropertyUpcomingMaintenanceOccurrencesOptions,
  listPropertyUpcomingMaintenanceOccurrencesQueryKey,
  promotePropertyMaintenanceOccurrenceMutation,
  skipPropertyMaintenanceOccurrenceMutation,
  snoozePropertyMaintenanceOccurrenceMutation,
  updatePropertyMaintenancePlanMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import {
  zCompleteOccurrenceRequest,
  zMaintenancePlanRequest,
  zPromoteOccurrenceRequest,
  zSkipOccurrenceRequest,
  zSnoozeOccurrenceRequest,
} from "@/api/generated/zod.gen";
import {
  handleProblem,
  mapProblemToFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { MoneyInput } from "@/components/economy/money";
import { AreaPicker } from "@/components/property/area-picker";
import { OverdueBadge } from "@/components/property/overdue-badge";
import { TagChips } from "@/components/property/tag-chips";
import { TagFilter } from "@/components/property/tag-filter";
import { TagPicker } from "@/components/property/tag-picker";
import { HistoryEntryForm } from "@/components/property/logbook/history-entry-form";
import { Badge } from "@/components/ui/badge";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isValidMoneyAmount, toMoneyRequest } from "@/lib/economy/money";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly, todayDateOnly } from "@/lib/property/dates";
import {
  MAINTENANCE_RECURRENCE_UNIT_OPTIONS,
  PROJECT_STATUS_OPTIONS,
} from "@/lib/property/enums";
import { groupOccurrencesByReminderDate } from "@/lib/property/maintenance";
import { maintenanceFilterParsers } from "@/lib/property/maintenance-filters";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";
import {
  FOCUS_RING_CLASS,
  focusElementId,
  useFocusTarget,
} from "@/lib/property/use-focus-target";
import { cn } from "@/lib/utils";

const TITLE_MAX = 160;
const DESCRIPTION_MAX = 2000;
const NOTES_MAX = 2000;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3">
      <div className="grid gap-0.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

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

function OccurrenceStatusBadge({
  status,
}: {
  status: MaintenanceOccurrenceStatus;
}) {
  const t = useTranslations("property.enums.occurrenceStatus");
  const variant =
    status === "Done"
      ? "default"
      : status === "Skipped"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{t(status)}</Badge>;
}

function ActiveBadge({ active }: { active: boolean }) {
  const t = useTranslations("property.maintenance.planStatus");
  return (
    <Badge variant={active ? "default" : "secondary"}>
      {active ? t("active") : t("inactive")}
    </Badge>
  );
}

function SuggestedHistoryPrompt({
  draft,
  householdId,
  onDismiss,
}: {
  draft: SuggestedHistoryEntryResponse;
  householdId: string;
  onDismiss: () => void;
}) {
  const t = useTranslations("property.maintenance.suggestedHistory");
  const [createOpen, setCreateOpen] = useState(false);
  return (
    <section className="grid gap-3 border border-dashed p-4">
      <div className="flex items-start gap-3">
        <CheckCircle2Icon className="mt-0.5 size-4 text-emerald-600" />
        <div className="grid gap-1">
          <h2 className="text-sm font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("description", {
              title: draft.title,
              date: formatDateOnly(draft.date),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
          {t("addCta")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>
          {t("dismiss")}
        </Button>
      </div>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("createTitle")}</DialogTitle>
            <DialogDescription>{t("createDescription")}</DialogDescription>
          </DialogHeader>
          <HistoryEntryForm
            householdId={householdId}
            mode="create"
            initialValues={draft}
            onCancel={() => setCreateOpen(false)}
            onSuccess={() => {
              setCreateOpen(false);
              onDismiss();
            }}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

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
  const tagIds = filters.tagIds.length > 0 ? filters.tagIds : undefined;

  const horizon = Math.max(1, Number.parseInt(horizonDays, 10) || 30);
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

function MaintenancePlanCard({
  plan,
  activeOnly,
  horizonDays,
  canWrite,
  highlighted,
}: {
  plan: MaintenancePlanResponse;
  activeOnly: boolean;
  horizonDays: number;
  canWrite: boolean;
  highlighted: boolean;
}) {
  const t = useTranslations("property.maintenance.plans");
  const tf = useTranslations("property.maintenance.form");
  const tu = useTranslations("property.enums.recurrenceUnit");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [editOpen, setEditOpen] = useState(false);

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

  const deleteMutation = useMutation({
    ...deletePropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("deletedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const deactivateMutation = useMutation({
    ...deactivatePropertyMaintenancePlanMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("deactivatedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  return (
    <li
      id={focusElementId("plan", plan.planId)}
      className={cn("grid gap-3 border p-4", highlighted && FOCUS_RING_CLASS)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{plan.title}</h3>
            <ActiveBadge active={plan.isActive} />
          </div>
          {plan.description ? (
            <p className="max-w-prose text-sm text-muted-foreground">
              {plan.description}
            </p>
          ) : null}
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <PencilIcon />
              {t("edit")}
            </Button>
            {plan.isActive ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={deactivateMutation.isPending}
                onClick={() =>
                  deactivateMutation.mutate({
                    path: { planId: plan.planId },
                    query: { householdId },
                  })
                }
              >
                <XCircleIcon />
                {deactivateMutation.isPending
                  ? t("deactivating")
                  : t("deactivate")}
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate({
                  path: { planId: plan.planId },
                  query: { householdId },
                })
              }
            >
              <Trash2Icon />
              {deleteMutation.isPending ? t("deleting") : t("delete")}
            </Button>
          </div>
        ) : null}
      </div>

      <dl className="grid gap-3 sm:grid-cols-4">
        <Detail label={t("area")}>{plan.areaName ?? "—"}</Detail>
        <Detail label={t("recurrence")}>
          {t("recurrenceValue", {
            interval: plan.recurrenceInterval,
            unit: tu(plan.recurrenceUnit),
          })}
        </Detail>
        <Detail label={t("anchorDate")}>
          {formatDateOnly(plan.anchorDate)}
        </Detail>
        <Detail label={t("leadTime")}>
          {t("leadTimeValue", { days: plan.leadTimeDays })}
        </Detail>
      </dl>

      <div className="grid gap-2">
        <TagChips tags={plan.tags} />
        {canWrite ? (
          <TagPicker
            targetType="MaintenancePlan"
            targetId={plan.planId}
            selectedTags={plan.tags ?? []}
            onAssigned={invalidate}
          />
        ) : null}
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{tf("editTitle")}</DialogTitle>
            <DialogDescription>{tf("help")}</DialogDescription>
          </DialogHeader>
          <MaintenancePlanForm
            plan={plan}
            activeOnly={activeOnly}
            horizonDays={horizonDays}
            onCancel={() => setEditOpen(false)}
            onSuccess={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </li>
  );
}

function MaintenancePlanForm({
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

type OccurrenceDialogState = {
  completeOpen: boolean;
  skipOpen: boolean;
  promoteOpen: boolean;
  snoozeOpen: boolean;
  notes: string;
  snoozeUntil: string;
  snoozeReason: string;
  fieldErrors: Record<string, string>;
};

const OCCURRENCE_DIALOG_INITIAL_STATE: OccurrenceDialogState = {
  completeOpen: false,
  skipOpen: false,
  promoteOpen: false,
  snoozeOpen: false,
  notes: "",
  snoozeUntil: "",
  snoozeReason: "",
  fieldErrors: {},
};

type OccurrenceDialogAction =
  | { type: "openComplete"; open: boolean }
  | { type: "openSkip"; open: boolean }
  | { type: "openPromote"; open: boolean }
  | { type: "openSnooze"; open: boolean }
  | { type: "notes"; notes: string }
  | { type: "snoozeUntil"; snoozeUntil: string }
  | { type: "snoozeReason"; snoozeReason: string }
  | { type: "fieldErrors"; fieldErrors: Record<string, string> }
  | { type: "resetNotesAndDialogs" }
  | { type: "resetSnooze" };

function occurrenceDialogReducer(
  state: OccurrenceDialogState,
  action: OccurrenceDialogAction,
): OccurrenceDialogState {
  switch (action.type) {
    case "openComplete":
      return { ...state, completeOpen: action.open };
    case "openSkip":
      return { ...state, skipOpen: action.open };
    case "openPromote":
      return { ...state, promoteOpen: action.open };
    case "openSnooze":
      // Opening clears any stale validation error from a previous attempt.
      return { ...state, snoozeOpen: action.open, fieldErrors: {} };
    case "notes":
      return { ...state, notes: action.notes };
    case "snoozeUntil":
      return { ...state, snoozeUntil: action.snoozeUntil };
    case "snoozeReason":
      return { ...state, snoozeReason: action.snoozeReason };
    case "fieldErrors":
      return { ...state, fieldErrors: action.fieldErrors };
    case "resetNotesAndDialogs":
      return { ...state, completeOpen: false, skipOpen: false, notes: "" };
    case "resetSnooze":
      return {
        ...state,
        snoozeOpen: false,
        snoozeUntil: "",
        snoozeReason: "",
        fieldErrors: {},
      };
  }
}

function OccurrenceRow({
  occurrence,
  horizonDays,
  householdSlug,
  canWrite,
  highlighted,
  onSuggestedHistory,
}: {
  occurrence: UpcomingOccurrenceItem;
  horizonDays: number;
  householdSlug: string;
  canWrite: boolean;
  highlighted: boolean;
  onSuggestedHistory: (draft: SuggestedHistoryEntryResponse | null) => void;
}) {
  const t = useTranslations("property.maintenance.occurrences");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const { push } = useRouter();
  const [dialogState, dispatchDialog] = useReducer(
    occurrenceDialogReducer,
    OCCURRENCE_DIALOG_INITIAL_STATE,
  );

  const invalidateOccurrences = async () => {
    await queryClient.invalidateQueries({
      queryKey: listPropertyUpcomingMaintenanceOccurrencesQueryKey({
        query: { householdId, horizonDays },
      }),
    });
  };

  const completeMutation = useMutation({
    ...completePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await invalidateOccurrences();
      onSuggestedHistory(response.suggestedHistoryEntry);
      toast.success(
        response.nextOccurrence
          ? t("completedWithNext", {
              date: formatDateOnly(response.nextOccurrence.dueDate),
            })
          : t("completedToast"),
      );
      dispatchDialog({ type: "resetNotesAndDialogs" });
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const skipMutation = useMutation({
    ...skipPropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await invalidateOccurrences();
      toast.success(
        response.nextOccurrence
          ? t("skippedWithNext", {
              date: formatDateOnly(response.nextOccurrence.dueDate),
            })
          : t("skippedToast"),
      );
      dispatchDialog({ type: "resetNotesAndDialogs" });
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const promoteMutation = useMutation({
    ...promotePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async (response) => {
      await Promise.all([
        invalidateOccurrences(),
        queryClient.invalidateQueries({
          queryKey: listPropertyProjectsQueryKey({ query: { householdId } }),
        }),
      ]);
      toast.success(t("promotedToast"));
      push(
        `/app/h/${householdSlug}/property/projects/${response.project.projectId}`,
      );
    },
    onError: (error) => {
      const problem = error as unknown as ProblemDetails;
      const errors = mapProblemToFieldErrors(problem);
      if (Object.keys(errors).length > 0) {
        dispatchDialog({ type: "fieldErrors", fieldErrors: errors });
        return;
      }
      handleProblem(problem);
    },
  });

  const snoozeMutation = useMutation({
    ...snoozePropertyMaintenanceOccurrenceMutation(),
    onSuccess: async () => {
      await invalidateOccurrences();
      toast.success(t("snoozedToast"));
      dispatchDialog({ type: "resetSnooze" });
    },
    onError: (error) => {
      const problem = error as unknown as ProblemDetails;
      const errors = mapProblemToFieldErrors(problem);
      if (Object.keys(errors).length > 0) {
        dispatchDialog({ type: "fieldErrors", fieldErrors: errors });
        return;
      }
      handleProblem(problem);
    },
  });

  const clearSnoozeMutation = useMutation({
    ...clearPropertyMaintenanceOccurrenceSnoozeMutation(),
    onSuccess: async () => {
      await invalidateOccurrences();
      toast.success(t("snoozeClearedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const submitComplete = () => {
    const parsed = zCompleteOccurrenceRequest.safeParse({
      householdId,
      notes: dialogState.notes.trim() || null,
    });
    if (!parsed.success) return;
    completeMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  const submitSnooze = () => {
    // The backend rejects a past/today `snoozedUntil`; validate before submit
    // (DateOnly lexical compare, §1.18) and surface a field error otherwise.
    if (
      !dialogState.snoozeUntil ||
      dialogState.snoozeUntil <= todayDateOnly()
    ) {
      dispatchDialog({
        type: "fieldErrors",
        fieldErrors: { snoozedUntil: t("snoozeFuture") },
      });
      return;
    }
    const parsed = zSnoozeOccurrenceRequest.safeParse({
      householdId,
      snoozedUntil: dialogState.snoozeUntil,
      reason: dialogState.snoozeReason.trim() || null,
    });
    if (!parsed.success) {
      dispatchDialog({
        type: "fieldErrors",
        fieldErrors: { snoozedUntil: t("snoozeFuture") },
      });
      return;
    }
    snoozeMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  const submitSkip = () => {
    const parsed = zSkipOccurrenceRequest.safeParse({
      householdId,
      notes: dialogState.notes.trim() || null,
    });
    if (!parsed.success) return;
    skipMutation.mutate({
      path: { occurrenceId: occurrence.occurrenceId },
      body: parsed.data,
    });
  };

  return (
    <li
      id={focusElementId("occurrence", occurrence.occurrenceId)}
      className={cn("grid gap-3 border p-4", highlighted && FOCUS_RING_CLASS)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold">{occurrence.planTitle}</h4>
            <OccurrenceStatusBadge status={occurrence.status} />
            {/* A snoozed-but-past-due occurrence still reports isOverdue:true
                (§1.18) — render the overdue badge alongside the snooze info. */}
            <OverdueBadge
              isOverdue={occurrence.isOverdue}
              daysOverdue={occurrence.daysOverdue}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{occurrence.areaName ?? t("noArea")}</span>
            <span>
              {t("dueDate", { date: formatDateOnly(occurrence.dueDate) })}
            </span>
          </div>
          {occurrence.snoozedUntil ? (
            <p className="text-xs text-muted-foreground">
              {t("snoozedUntil", {
                date: formatDateOnly(occurrence.snoozedUntil),
              })}
              {occurrence.snoozeReason
                ? ` · ${t("snoozeReasonLabel")}: ${occurrence.snoozeReason}`
                : null}
            </p>
          ) : null}
        </div>
        {canWrite && occurrence.status === "Upcoming" ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                dispatchDialog({ type: "openComplete", open: true })
              }
            >
              <CheckCircle2Icon />
              {t("complete")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatchDialog({ type: "openSkip", open: true })}
            >
              <XCircleIcon />
              {t("skip")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatchDialog({ type: "openSnooze", open: true })}
            >
              <AlarmClockIcon />
              {t("snooze")}
            </Button>
            {occurrence.snoozedUntil ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={clearSnoozeMutation.isPending}
                onClick={() =>
                  clearSnoozeMutation.mutate({
                    path: { occurrenceId: occurrence.occurrenceId },
                    query: { householdId },
                  })
                }
              >
                <BellOffIcon />
                {clearSnoozeMutation.isPending
                  ? t("clearingSnooze")
                  : t("clearSnooze")}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                dispatchDialog({ type: "openPromote", open: true })
              }
            >
              <WrenchIcon />
              {t("promote")}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-2">
        <TagChips tags={occurrence.tags} />
        {canWrite ? (
          <TagPicker
            targetType="MaintenanceOccurrence"
            targetId={occurrence.occurrenceId}
            selectedTags={occurrence.tags ?? []}
            onAssigned={invalidateOccurrences}
          />
        ) : null}
      </div>

      <Dialog
        open={dialogState.completeOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openComplete", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("completeTitle")}</DialogTitle>
          </DialogHeader>
          <NotesDialogBody
            notes={dialogState.notes}
            pending={completeMutation.isPending}
            submitLabel={t("complete")}
            onNotesChange={(notes) => dispatchDialog({ type: "notes", notes })}
            onCancel={() =>
              dispatchDialog({ type: "openComplete", open: false })
            }
            onSubmit={submitComplete}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.skipOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openSkip", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("skipTitle")}</DialogTitle>
          </DialogHeader>
          <NotesDialogBody
            notes={dialogState.notes}
            pending={skipMutation.isPending}
            submitLabel={t("skip")}
            onNotesChange={(notes) => dispatchDialog({ type: "notes", notes })}
            onCancel={() => dispatchDialog({ type: "openSkip", open: false })}
            onSubmit={submitSkip}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.snoozeOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openSnooze", open })}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("snoozeTitle")}</DialogTitle>
            <DialogDescription>{t("snoozeDescription")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field data-invalid={Boolean(dialogState.fieldErrors.snoozedUntil)}>
              <FieldLabel htmlFor="snooze-until">
                {t("snoozeUntil.label")}
              </FieldLabel>
              <FieldContent>
                <Input
                  id="snooze-until"
                  type="date"
                  min={todayDateOnly()}
                  value={dialogState.snoozeUntil}
                  onChange={(event) =>
                    dispatchDialog({
                      type: "snoozeUntil",
                      snoozeUntil: event.target.value,
                    })
                  }
                  aria-invalid={Boolean(dialogState.fieldErrors.snoozedUntil)}
                />
                <FieldError>{dialogState.fieldErrors.snoozedUntil}</FieldError>
              </FieldContent>
            </Field>
            <Field>
              <FieldLabel htmlFor="snooze-reason">
                {t("snoozeReason.label")}
              </FieldLabel>
              <FieldContent>
                <Textarea
                  id="snooze-reason"
                  maxLength={NOTES_MAX}
                  value={dialogState.snoozeReason}
                  onChange={(event) =>
                    dispatchDialog({
                      type: "snoozeReason",
                      snoozeReason: event.target.value,
                    })
                  }
                />
              </FieldContent>
            </Field>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  dispatchDialog({ type: "openSnooze", open: false })
                }
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                disabled={snoozeMutation.isPending}
                onClick={submitSnooze}
              >
                {snoozeMutation.isPending ? t("saving") : t("snooze")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogState.promoteOpen}
        onOpenChange={(open) => dispatchDialog({ type: "openPromote", open })}
      >
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("promoteTitle")}</DialogTitle>
            <DialogDescription>{t("promoteDescription")}</DialogDescription>
          </DialogHeader>
          <PromoteOccurrenceForm
            occurrence={occurrence}
            fieldErrors={dialogState.fieldErrors}
            isPending={promoteMutation.isPending}
            onCancel={() =>
              dispatchDialog({ type: "openPromote", open: false })
            }
            onSubmit={(body) =>
              promoteMutation.mutate({
                path: { occurrenceId: occurrence.occurrenceId },
                body,
              })
            }
          />
        </DialogContent>
      </Dialog>
    </li>
  );
}

function NotesDialogBody({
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

type PromoteDraftState = {
  name?: string;
  description: string;
  status: ProjectStatus;
  // `undefined` → fall back to the occurrence's area; `null` → explicitly no
  // area; a string → a chosen areaId.
  areaId?: string | null;
  targetStartDate?: string;
  targetEndDate: string;
  budgetEstimate: string;
  notes: string;
  localErrors: Record<string, string>;
};

const PROMOTE_DRAFT_INITIAL_STATE: PromoteDraftState = {
  description: "",
  status: "Planning",
  targetEndDate: "",
  budgetEstimate: "",
  notes: "",
  localErrors: {},
};

type PromoteDraftAction =
  | {
      type: "field";
      field: keyof Omit<PromoteDraftState, "localErrors" | "areaId">;
      value: string;
    }
  | { type: "areaId"; areaId: string | null }
  | { type: "status"; status: ProjectStatus }
  | { type: "localErrors"; localErrors: Record<string, string> };

function promoteDraftReducer(
  state: PromoteDraftState,
  action: PromoteDraftAction,
): PromoteDraftState {
  switch (action.type) {
    case "field":
      return { ...state, [action.field]: action.value };
    case "areaId":
      return { ...state, areaId: action.areaId };
    case "status":
      return { ...state, status: action.status };
    case "localErrors":
      return { ...state, localErrors: action.localErrors };
  }
}

function PromoteOccurrenceForm({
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
      dispatchDraft({
        type: "localErrors",
        localErrors: { name: t("invalidField") },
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
        <Field>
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
          </FieldContent>
        </Field>
        <Field>
          <FieldLabel htmlFor="promote-area">{t("area.label")}</FieldLabel>
          <FieldContent>
            <AreaPicker
              id="promote-area"
              value={areaId}
              onChange={(next) =>
                dispatchDraft({ type: "areaId", areaId: next })
              }
              selectedAreaName={occurrence.areaName}
            />
          </FieldContent>
        </Field>
        <Field>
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
            />
          </FieldContent>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field>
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
              />
            </FieldContent>
          </Field>
          <Field>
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
              />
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
        <Field>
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
            />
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
