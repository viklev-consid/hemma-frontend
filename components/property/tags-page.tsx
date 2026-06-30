"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { PropertyTagResponse } from "@/api/generated";
import {
  archivePropertyTagMutation,
  listPropertyTagsOptions,
  listPropertyTagsQueryKey,
  unarchivePropertyTagMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { handleProblem, type ProblemDetails } from "@/api/problems";
import { TagFormDialog } from "@/components/property/tag-form-dialog";
import { PropertyListSkeleton } from "@/components/property/property-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useHousehold } from "@/lib/household-context";
import { sortTagsByName } from "@/lib/property/tags";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";

/**
 * Tags management. Mirrors Areas (§1.16) but tags are NOT reorderable (no
 * `sortOrder`, no reorder endpoint) — listed alphabetically. Tags are archived,
 * never deleted; names are unique case-insensitive per household, with
 * conflicts surfaced as a field error in the create/rename dialog.
 */
export function TagsPage() {
  const t = useTranslations("property.tags");
  const { householdId } = useHousehold();
  const queryClient = useQueryClient();
  const canWrite = useCanWriteProperty(householdId);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<PropertyTagResponse | null>(null);

  const { data, isLoading } = useQuery(
    listPropertyTagsOptions({ query: { householdId, includeArchived } }),
  );
  const tags = sortTagsByName(data?.tags ?? []);
  const activeTags = tags.filter((tag) => !tag.isArchived);
  const archivedTags = tags.filter((tag) => tag.isArchived);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: listPropertyTagsQueryKey({ query: { householdId } }).slice(
        0,
        1,
      ),
    });

  const archiveMutation = useMutation({
    ...archivePropertyTagMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("archivedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const unarchiveMutation = useMutation({
    ...unarchivePropertyTagMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("unarchivedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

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

      <div className="flex items-center gap-2">
        <Switch
          id="tags-include-archived"
          checked={includeArchived}
          onCheckedChange={setIncludeArchived}
        />
        <Label htmlFor="tags-include-archived">{t("includeArchived")}</Label>
      </div>

      {isLoading ? (
        <PropertyListSkeleton />
      ) : activeTags.length === 0 && archivedTags.length === 0 ? (
        <Empty>
          <EmptyTitle>{t("empty.title")}</EmptyTitle>
          <EmptyDescription>{t("empty.description")}</EmptyDescription>
        </Empty>
      ) : (
        <ul className="grid gap-2">
          {activeTags.map((tag) => (
            <li
              key={tag.tagId}
              className="flex items-center justify-between gap-3 border p-3"
            >
              <div className="flex items-center gap-2">
                {tag.color ? (
                  <span
                    aria-hidden
                    className="size-3 shrink-0 rounded-full border"
                    style={{ backgroundColor: tag.color }}
                  />
                ) : null}
                <span className="text-sm font-medium">{tag.name}</span>
              </div>
              {canWrite ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("edit")}
                    onClick={() => setEditing(tag)}
                  >
                    <PencilIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("archive")}
                    disabled={archiveMutation.isPending}
                    onClick={() =>
                      archiveMutation.mutate({
                        path: { tagId: tag.tagId },
                        query: { householdId },
                      })
                    }
                  >
                    <ArchiveIcon />
                  </Button>
                </div>
              ) : null}
            </li>
          ))}

          {archivedTags.map((tag) => (
            <li
              key={tag.tagId}
              className="flex items-center justify-between gap-3 border border-dashed p-3 text-muted-foreground"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm">{tag.name}</span>
                <Badge variant="secondary">{t("archivedBadge")}</Badge>
              </div>
              {canWrite ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={unarchiveMutation.isPending}
                  onClick={() =>
                    unarchiveMutation.mutate({
                      path: { tagId: tag.tagId },
                      query: { householdId },
                    })
                  }
                >
                  <ArchiveRestoreIcon />
                  {t("unarchive")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <TagFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <TagFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        tag={editing ?? undefined}
      />
    </div>
  );
}
