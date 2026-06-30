"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";

import type { HistoryEntryType, TimelineItemResponse } from "@/api/generated";
import { listPropertyTimelineInfiniteOptions } from "@/api/generated/@tanstack/react-query.gen";
import { Money } from "@/components/economy/money";
import { AreaPicker } from "@/components/property/area-picker";
import { PropertyListSkeleton } from "@/components/property/property-skeletons";
import { TagChips } from "@/components/property/tag-chips";
import { TagFilter } from "@/components/property/tag-filter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import { formatDateOnly } from "@/lib/property/dates";
import { HISTORY_ENTRY_TYPE_OPTIONS } from "@/lib/property/enums";
import { logbookFilterParsers } from "@/lib/property/logbook-filters";
import { tagIdsFilterParam } from "@/lib/property/tags";

const ALL = "__all__";
const TIMELINE_PAGE_SIZE = 50;

function HistoryTypeBadge({ type }: { type: HistoryEntryType }) {
  const t = useTranslations("property.enums.historyType");
  return (
    <Badge variant={type === "Manual" ? "secondary" : "outline"}>
      {t(type)}
    </Badge>
  );
}

function TimelineCard({ item }: { item: TimelineItemResponse }) {
  const t = useTranslations("property.timeline.list");
  return (
    <article className="grid gap-2 border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{item.title}</h2>
            <HistoryTypeBadge type={item.type} />
          </div>
          <p className="text-xs text-muted-foreground">
            {formatDateOnly(item.date)}
            {item.areaName ? ` · ${item.areaName}` : ""}
          </p>
        </div>
        {item.cost ? (
          <Money value={item.cost} className="text-sm font-medium" />
        ) : (
          <span className="text-sm text-muted-foreground">{t("noCost")}</span>
        )}
      </div>
      <TagChips tags={item.tags} />
      {item.photoCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("photoCount", { count: item.photoCount })}
        </p>
      ) : null}
    </article>
  );
}

export function TimelinePage() {
  const t = useTranslations("property.timeline");
  const typeT = useTranslations("property.enums.historyType");
  const { householdId } = useHousehold();
  const [filters, setFilters] = useQueryStates(logbookFilterParsers);

  const query = {
    householdId,
    year: filters.year ?? undefined,
    areaId: filters.areaId?.trim() || undefined,
    type: filters.type ?? undefined,
    tagIds: tagIdsFilterParam(filters.tagIds),
    limit: TIMELINE_PAGE_SIZE,
  };

  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery({
      ...listPropertyTimelineInfiniteOptions({ query }),
      initialPageParam: 0,
      getNextPageParam: (lastPage, allPages) => {
        // Offset-based paging (§ Phase 11): advance by the number of items
        // loaded so far while the backend reports more remain.
        if (!lastPage.hasMore) return undefined;
        return allPages.reduce((sum, page) => sum + page.items.length, 0);
      },
    });

  const items = data?.pages.flatMap((page) => page.items) ?? [];
  const totalCount = data?.pages[0]?.totalCount ?? items.length;

  return (
    <div className="grid gap-5">
      <header className="grid gap-1">
        <h1 className="text-lg font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-3 border p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-2">
          <Label htmlFor="timeline-year">{t("filters.year")}</Label>
          <Input
            id="timeline-year"
            type="number"
            inputMode="numeric"
            value={filters.year ?? ""}
            onChange={(event) =>
              void setFilters({
                year: event.target.value ? Number(event.target.value) : null,
              })
            }
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="timeline-area">{t("filters.area")}</Label>
          <AreaPicker
            id="timeline-area"
            value={filters.areaId}
            onChange={(next) => void setFilters({ areaId: next })}
            showCreate={false}
            noneLabel={t("filters.all")}
          />
        </div>
        <div className="grid gap-2">
          <Label>{t("filters.type")}</Label>
          <Select
            value={filters.type ?? ALL}
            onValueChange={(value) =>
              void setFilters({
                type: value === ALL ? null : (value as HistoryEntryType),
              })
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                {(value) =>
                  value === ALL
                    ? t("filters.all")
                    : typeT(value as HistoryEntryType)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("filters.all")}</SelectItem>
              {HISTORY_ENTRY_TYPE_OPTIONS.map((type) => (
                <SelectItem key={type} value={type}>
                  {typeT(type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="timeline-tags">{t("filters.tags")}</Label>
          <TagFilter
            id="timeline-tags"
            value={filters.tagIds}
            onValueChange={(next) => void setFilters({ tagIds: next })}
          />
        </div>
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
            <TimelineCard
              key={`${item.sourceType}:${item.sourceId}`}
              item={item}
            />
          ))}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {t("count", { shown: items.length, total: totalCount })}
            </span>
            {hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {isFetchingNextPage ? t("loading") : t("loadMore")}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
