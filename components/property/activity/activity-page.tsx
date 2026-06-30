"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useQueryState } from "nuqs";
import { parseAsStringLiteral } from "nuqs";

import type {
  PropertyActivityCountResponse,
  PropertyActivityItemResponse,
  PropertyActivityTargetType,
} from "@/api/generated";
import {
  getPropertyActivitySummaryOptions,
  listPropertyActivityOptions,
} from "@/api/generated/@tanstack/react-query.gen";
import { PropertyListSkeleton } from "@/components/property/property-skeletons";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import {
  activityTargetHref,
  humanizeVerb,
  PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS,
} from "@/lib/property/activity";
import { formatTimestamp } from "@/lib/property/dates";

const ALL = "__all__";
const ACTIVITY_LIMIT = 50;

/** A single summary stat group (by verb or by target type). */
function SummaryTiles({
  heading,
  counts,
  labelFor,
}: {
  heading: string;
  counts: readonly PropertyActivityCountResponse[];
  labelFor: (key: string) => string;
}) {
  const t = useTranslations("property.activity.summary");
  return (
    <div className="grid gap-2">
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {heading}
      </h2>
      {counts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {counts.map((entry) => (
            <div key={entry.key} className="grid gap-1 border p-3">
              <span className="text-lg font-semibold tabular-nums">
                {entry.count}
              </span>
              <span className="text-xs text-muted-foreground">
                {labelFor(entry.key)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Actor attribution — null actor is a system action. */
function ActorLabel({ actorId }: { actorId: string | null }) {
  const t = useTranslations("property.activity.actor");
  return (
    <span className="text-xs text-muted-foreground">
      {actorId ? t("member") : t("system")}
    </span>
  );
}

function ActivityRow({
  item,
  slug,
}: {
  item: PropertyActivityItemResponse;
  slug: string;
}) {
  const targetT = useTranslations("property.activity.targetType");
  // `verb` is an open backend string (§ Phase 11), so the override namespace is
  // keyed dynamically — typed messages can't model that (the map starts empty),
  // hence the loose cast. Prefer a localized override when present, else
  // humanize the raw verb.
  const verbT = useTranslations("property.activity.verb") as unknown as {
    has: (key: string) => boolean;
    (key: string): string;
  };
  const verbLabel = verbT.has(item.verb)
    ? verbT(item.verb)
    : humanizeVerb(item.verb);
  const href = activityTargetHref(slug, item.targetType, item.targetId);

  return (
    <article className="grid gap-2 border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm font-medium">{item.summary}</p>
        <Badge variant="outline">{verbLabel}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{formatTimestamp(item.occurredAt)}</span>
        <span aria-hidden>·</span>
        <ActorLabel actorId={item.actorId} />
        <span aria-hidden>·</span>
        {href ? (
          <Link
            className="text-primary underline-offset-4 hover:underline"
            href={href}
          >
            {targetT(item.targetType)}
          </Link>
        ) : (
          <span>{targetT(item.targetType)}</span>
        )}
      </div>
    </article>
  );
}

export function ActivityPage() {
  const t = useTranslations("property.activity");
  const targetT = useTranslations("property.activity.targetType");
  const summaryT = useTranslations("property.activity.summary");
  const { householdId, slug } = useHousehold();
  const [targetType, setTargetType] = useQueryState(
    "targetType",
    parseAsStringLiteral(PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS),
  );

  const { data: summary } = useQuery(
    getPropertyActivitySummaryOptions({ query: { householdId } }),
  );
  const { data, isLoading } = useQuery(
    listPropertyActivityOptions({
      query: {
        householdId,
        targetType: targetType ?? undefined,
        limit: ACTIVITY_LIMIT,
      },
    }),
  );
  const items = data?.items ?? [];

  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="text-lg font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-4">
        <SummaryTiles
          heading={summaryT("byVerb")}
          counts={summary?.byVerb ?? []}
          labelFor={humanizeVerb}
        />
        <SummaryTiles
          heading={summaryT("byTargetType")}
          counts={summary?.byTargetType ?? []}
          labelFor={(key) =>
            PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS.includes(
              key as PropertyActivityTargetType,
            )
              ? targetT(key as PropertyActivityTargetType)
              : humanizeVerb(key)
          }
        />
      </div>

      <div className="grid gap-2 sm:max-w-xs">
        <Label htmlFor="activity-target">{t("filters.targetType")}</Label>
        <Select
          value={targetType ?? ALL}
          onValueChange={(value) =>
            void setTargetType(
              value === ALL ? null : (value as PropertyActivityTargetType),
            )
          }
        >
          <SelectTrigger id="activity-target" className="w-full">
            <SelectValue>
              {(value) =>
                value === ALL
                  ? t("filters.all")
                  : targetT(value as PropertyActivityTargetType)
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("filters.all")}</SelectItem>
            {PROPERTY_ACTIVITY_TARGET_TYPE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {targetT(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <PropertyListSkeleton />
      ) : items.length === 0 ? (
        <Empty>
          <EmptyTitle>{t("empty.title")}</EmptyTitle>
          <EmptyDescription>{t("empty.description")}</EmptyDescription>
        </Empty>
      ) : (
        <div className="grid gap-3">
          {items.map((item) => (
            <ActivityRow key={item.activityId} item={item} slug={slug} />
          ))}
          {items.length === ACTIVITY_LIMIT ? (
            <p className="text-center text-xs text-muted-foreground">
              {t("truncated", { limit: ACTIVITY_LIMIT })}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
