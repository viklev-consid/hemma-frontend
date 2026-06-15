"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type { PropertyAreaResponse } from "@/api/generated";
import {
  archivePropertyAreaMutation,
  listPropertyAreasOptions,
  listPropertyAreasQueryKey,
  reorderPropertyAreasMutation,
  unarchivePropertyAreaMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import { handleProblem, type ProblemDetails } from "@/api/problems";
import { AreaFormDialog } from "@/components/property/area-form-dialog";
import { PropertyListSkeleton } from "@/components/property/property-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useHousehold } from "@/lib/household-context";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";

/**
 * Areas management. Areas are archived (never deleted) and reorderable
 * (Up/Down, mirroring project tasks — §1.16); reorder sends the complete id
 * set in the new order. Names are unique case-insensitive per household —
 * conflicts surface as a field error in the create/rename dialog.
 */
export function AreasPage() {
  const t = useTranslations("property.areas");
  const { householdId } = useHousehold();
  const queryClient = useQueryClient();
  const canWrite = useCanWriteProperty(householdId);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<PropertyAreaResponse | null>(null);

  const { data, isLoading } = useQuery(
    listPropertyAreasOptions({ query: { householdId, includeArchived } }),
  );
  const areas = [...(data?.areas ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  // Reorder only ever applies to the active (non-archived) areas, which carry
  // the canonical sortOrder; archived rows are listed read-only below.
  const activeAreas = areas.filter((area) => !area.isArchived);
  const archivedAreas = areas.filter((area) => area.isArchived);

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: listPropertyAreasQueryKey({ query: { householdId } }).slice(
        0,
        1,
      ),
    });

  const reorderMutation = useMutation({
    ...reorderPropertyAreasMutation(),
    onSuccess: invalidate,
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const archiveMutation = useMutation({
    ...archivePropertyAreaMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("archivedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const unarchiveMutation = useMutation({
    ...unarchivePropertyAreaMutation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("unarchivedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });
  const reorderPending = reorderMutation.isPending;

  const moveArea = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= activeAreas.length) return;
    const next = [...activeAreas];
    [next[index], next[target]] = [next[target], next[index]];
    reorderMutation.mutate({
      body: { householdId, areaIds: next.map((area) => area.areaId) },
    });
  };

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
          id="areas-include-archived"
          checked={includeArchived}
          onCheckedChange={setIncludeArchived}
        />
        <Label htmlFor="areas-include-archived">{t("includeArchived")}</Label>
      </div>

      {isLoading ? (
        <PropertyListSkeleton />
      ) : activeAreas.length === 0 && archivedAreas.length === 0 ? (
        <Empty>
          <EmptyTitle>{t("empty.title")}</EmptyTitle>
          <EmptyDescription>{t("empty.description")}</EmptyDescription>
        </Empty>
      ) : (
        <ul className="grid gap-2">
          {activeAreas.map((area, index) => (
            <li
              key={area.areaId}
              className="flex items-center justify-between gap-3 border p-3"
            >
              <div className="grid gap-0.5">
                <span className="text-sm font-medium">{area.name}</span>
                {area.description ? (
                  <span className="text-xs text-muted-foreground">
                    {area.description}
                  </span>
                ) : null}
              </div>
              {canWrite ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("moveUp")}
                    disabled={index === 0 || reorderPending}
                    onClick={() => moveArea(index, "up")}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("moveDown")}
                    disabled={
                      index === activeAreas.length - 1 || reorderPending
                    }
                    onClick={() => moveArea(index, "down")}
                  >
                    <ArrowDownIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("edit")}
                    onClick={() => setEditing(area)}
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
                        path: { areaId: area.areaId },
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

          {archivedAreas.map((area) => (
            <li
              key={area.areaId}
              className="flex items-center justify-between gap-3 border border-dashed p-3 text-muted-foreground"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm">{area.name}</span>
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
                      path: { areaId: area.areaId },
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

      <AreaFormDialog open={createOpen} onOpenChange={setCreateOpen} />
      <AreaFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        area={editing ?? undefined}
      />
    </div>
  );
}
