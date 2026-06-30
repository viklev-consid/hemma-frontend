"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import type { PropertyAreaResponse } from "@/api/generated";
import { listPropertyAreasOptions } from "@/api/generated/@tanstack/react-query.gen";
import { AreaFormDialog } from "@/components/property/area-form-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHousehold } from "@/lib/household-context";
import { useCanWriteProperty } from "@/lib/property/use-can-write-property";

/** Sentinel value for the "No area" option — `Select` needs a string value. */
const NONE = "__none__";

type AreaPickerProps = {
  id?: string;
  value: string | null;
  onChange: (areaId: string | null) => void;
  /**
   * Name of the currently-selected area, used so an already-selected area that
   * has since been archived still renders its label even though the picker's
   * option list excludes archived areas (§1.16).
   */
  selectedAreaName?: string | null;
  ariaInvalid?: boolean;
  disabled?: boolean;
  /** Hide the inline "New area" affordance (e.g. in list filters). */
  showCreate?: boolean;
  /** Override the empty-option label (e.g. "All areas" in a filter). */
  noneLabel?: string;
};

/**
 * Area selector backing the `areaId` field on every area-bearing form
 * (project / maintenance plan / occurrence-promote / history). Its option list
 * subscribes to the non-archived areas catalog; the display of an existing
 * record reads `record.areaName` directly (§1.16), so this is the only place
 * that queries the catalog — for options, not for name resolution.
 *
 * Write-capable callers get an inline "New area" affordance that opens the
 * shared create dialog and auto-selects the result.
 */
export function AreaPicker({
  id,
  value,
  onChange,
  selectedAreaName,
  ariaInvalid,
  disabled,
  showCreate = true,
  noneLabel,
}: AreaPickerProps) {
  const t = useTranslations("property.areas.picker");
  const { householdId } = useHousehold();
  const canWrite = useCanWriteProperty(householdId);
  const [createOpen, setCreateOpen] = useState(false);

  const { data } = useQuery(
    listPropertyAreasOptions({ query: { householdId } }),
  );
  const areas = data?.areas ?? [];

  // The selected area may have been archived after it was assigned — the
  // catalog query omits archived rows, so synthesize a display-only option from
  // the record's `areaName` to avoid silently dropping the selection (§1.16).
  const selectedMissing =
    value !== null && !areas.some((area) => area.areaId === value);

  const handleCreated = (area: PropertyAreaResponse) => {
    onChange(area.areaId);
  };

  return (
    <div className="flex items-center gap-2">
      <Select
        value={value ?? NONE}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={ariaInvalid}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{noneLabel ?? t("none")}</SelectItem>
          {selectedMissing && value !== null ? (
            <SelectItem value={value}>
              {selectedAreaName ?? t("archivedFallback")}
            </SelectItem>
          ) : null}
          {areas.map((area) => (
            <SelectItem key={area.areaId} value={area.areaId}>
              {area.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {showCreate && canWrite ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("new")}
            onClick={() => setCreateOpen(true)}
          >
            <PlusIcon />
          </Button>
          <AreaFormDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            onSaved={handleCreated}
          />
        </>
      ) : null}
    </div>
  );
}
