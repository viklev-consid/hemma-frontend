"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryStates } from "nuqs";
import { toast } from "sonner";

import type { HistoryEntryResponse, HistoryEntryType } from "@/api/generated";
import {
  deletePropertyHistoryEntryMutation,
  listPropertyHistoryOptions,
  listPropertyHistoryQueryKey,
} from "@/api/generated/@tanstack/react-query.gen";
import { handleProblem, type ProblemDetails } from "@/api/problems";
import { Money } from "@/components/economy/money";
import { AreaPicker } from "@/components/property/area-picker";
import { HistoryEntryForm } from "@/components/property/logbook/history-entry-form";
import { PropertyListSkeleton } from "@/components/property/property-skeletons";
import { TagChips } from "@/components/property/tag-chips";
import { TagFilter } from "@/components/property/tag-filter";
import { TagPicker } from "@/components/property/tag-picker";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { historyPhotoContentUrl } from "@/lib/property/logbook";
import { tagIdsFilterParam } from "@/lib/property/tags";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";
import {
  FOCUS_RING_CLASS,
  focusElementId,
  useFocusTarget,
} from "@/lib/property/use-focus-target";
import { cn } from "@/lib/utils";

const ALL = "__all__";

function HistoryTypeBadge({ type }: { type: HistoryEntryType }) {
  const t = useTranslations("property.enums.historyType");
  return (
    <Badge variant={type === "Manual" ? "secondary" : "outline"}>
      {t(type)}
    </Badge>
  );
}

function SourceLink({
  entry,
  slug,
}: {
  entry: HistoryEntryResponse;
  slug: string;
}) {
  const t = useTranslations("property.logbook.list");
  if (entry.sourceProjectId) {
    return (
      <Link
        className="text-xs text-primary underline-offset-4 hover:underline"
        href={`/app/h/${slug}/property/projects/${entry.sourceProjectId}`}
      >
        {t("source.project")}
      </Link>
    );
  }
  if (entry.sourceMaintenanceOccurrenceId) {
    return (
      <Link
        className="text-xs text-primary underline-offset-4 hover:underline"
        href={`/app/h/${slug}/property/maintenance?occurrence=${encodeURIComponent(entry.sourceMaintenanceOccurrenceId)}`}
      >
        {t("source.maintenance")}
      </Link>
    );
  }
  return (
    <span className="text-xs text-muted-foreground">{t("source.manual")}</span>
  );
}

function PhotoGrid({
  entry,
  householdId,
}: {
  entry: HistoryEntryResponse;
  householdId: string;
}) {
  const t = useTranslations("property.logbook.list");
  if (entry.photos.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {entry.photos.map((photo) => {
        const url = historyPhotoContentUrl({
          historyEntryId: entry.historyEntryId,
          blobKey: photo.key,
          householdId,
        });
        return (
          <a
            key={`${photo.container}:${photo.key}`}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="relative block size-16 overflow-hidden border bg-muted/30"
          >
            <Image
              src={url}
              alt={photo.fileName || t("photoAlt")}
              fill
              sizes="64px"
              className="object-cover"
              unoptimized
            />
          </a>
        );
      })}
    </div>
  );
}

function DeleteEntryButton({
  entry,
  householdId,
}: {
  entry: HistoryEntryResponse;
  householdId: string;
}) {
  const t = useTranslations("property.logbook.deleteConfirm");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    ...deletePropertyHistoryEntryMutation(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: listPropertyHistoryQueryKey({
          query: { householdId },
        }).slice(0, 1),
      });
      toast.success(t("deletedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="ghost" size="icon-sm">
            <Trash2Icon />
            <span className="sr-only">{t("trigger")}</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("description", { title: entry.title })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate({
                path: { historyEntryId: entry.historyEntryId },
                query: { householdId },
              })
            }
          >
            {mutation.isPending ? t("deleting") : t("confirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function LogbookPage() {
  const t = useTranslations("property.logbook");
  const typeT = useTranslations("property.enums.historyType");
  const { householdId, slug } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<HistoryEntryResponse | null>(null);
  const [filters, setFilters] = useQueryStates(logbookFilterParsers);

  const invalidateHistory = () =>
    queryClient.invalidateQueries({
      queryKey: listPropertyHistoryQueryKey({ query: { householdId } }).slice(
        0,
        1,
      ),
    });

  const query = {
    householdId,
    year: filters.year ?? undefined,
    areaId: filters.areaId?.trim() || undefined,
    type: filters.type ?? undefined,
    tagIds: tagIdsFilterParam(filters.tagIds),
  };
  const { data, isLoading } = useQuery(listPropertyHistoryOptions({ query }));
  const entries = data?.entries ?? [];

  // Deep-link focus (§ Phase 12): a notification can target a history entry;
  // scroll to and flash it once the list has loaded.
  const { highlightedId } = useFocusTarget("entry", !isLoading);

  return (
    <div className="grid gap-5">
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
          <HistoryEntryForm
            householdId={householdId}
            mode="create"
            onCancel={() => setCreateOpen(false)}
            onSuccess={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("form.editTitle")}</DialogTitle>
            <DialogDescription>{t("form.editHelp")}</DialogDescription>
          </DialogHeader>
          {editing ? (
            <HistoryEntryForm
              householdId={householdId}
              mode="edit"
              entry={editing}
              onCancel={() => setEditing(null)}
              onSuccess={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <div className="grid gap-3 border p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-2">
          <Label htmlFor="logbook-year">{t("filters.year")}</Label>
          <Input
            id="logbook-year"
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
          <Label htmlFor="logbook-area">{t("filters.area")}</Label>
          <AreaPicker
            id="logbook-area"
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
          <Label htmlFor="logbook-tags">{t("filters.tags")}</Label>
          <TagFilter
            id="logbook-tags"
            value={filters.tagIds}
            onValueChange={(next) => void setFilters({ tagIds: next })}
          />
        </div>
      </div>

      {isLoading ? (
        <PropertyListSkeleton />
      ) : entries.length === 0 ? (
        <Empty>
          <EmptyTitle>{t("empty.title")}</EmptyTitle>
          <EmptyDescription>{t("empty.description")}</EmptyDescription>
        </Empty>
      ) : (
        <div className="grid gap-3">
          {entries.map((entry) => (
            <article
              key={entry.historyEntryId}
              id={focusElementId("entry", entry.historyEntryId)}
              className={cn(
                "grid gap-3 border p-4",
                highlightedId === entry.historyEntryId && FOCUS_RING_CLASS,
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold">{entry.title}</h2>
                    <HistoryTypeBadge type={entry.type} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateOnly(entry.date)}
                    {entry.areaName ? ` · ${entry.areaName}` : ""}
                  </p>
                </div>
                {canWrite ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setEditing(entry)}
                    >
                      <PencilIcon />
                      <span className="sr-only">{t("list.edit")}</span>
                    </Button>
                    <DeleteEntryButton
                      entry={entry}
                      householdId={householdId}
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {entry.cost ? (
                  <Money value={entry.cost} className="text-sm font-medium" />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {t("list.noCost")}
                  </span>
                )}
                <SourceLink entry={entry} slug={slug} />
              </div>
              <PhotoGrid entry={entry} householdId={householdId} />
              <TagChips tags={entry.tags} />
              {canWrite ? (
                <TagPicker
                  targetType="HistoryEntry"
                  targetId={entry.historyEntryId}
                  selectedTags={entry.tags ?? []}
                  onAssigned={invalidateHistory}
                />
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
