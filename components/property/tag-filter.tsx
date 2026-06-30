"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { listPropertyTagsOptions } from "@/api/generated/@tanstack/react-query.gen";
import { TagMultiSelect } from "@/components/property/tag-multi-select";
import { useHousehold } from "@/lib/household-context";

type TagFilterProps = {
  id?: string;
  value: string[];
  onValueChange: (tagIds: string[]) => void;
};

/**
 * Tag filter for property list views — a multi-select over the non-archived tag
 * catalog bound to the list's `tagIds` URL state. Selected tags are AND-matched
 * server-side (§ Phase 9). Reused by projects / maintenance / logbook lists.
 */
export function TagFilter({ id, value, onValueChange }: TagFilterProps) {
  const t = useTranslations("property.tags.picker");
  const { householdId } = useHousehold();
  const { data } = useQuery(
    listPropertyTagsOptions({ query: { householdId } }),
  );

  return (
    <TagMultiSelect
      id={id}
      tags={data?.tags ?? []}
      value={value}
      onValueChange={onValueChange}
      placeholder={t("filterPlaceholder")}
    />
  );
}
