"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import type {
  PropertyTagResponse,
  PropertyTagTargetType,
} from "@/api/generated";
import {
  assignPropertyTagsMutation,
  listPropertyTagsOptions,
} from "@/api/generated/@tanstack/react-query.gen";
import { handleProblem, type ProblemDetails } from "@/api/problems";
import { TagMultiSelect } from "@/components/property/tag-multi-select";
import { useHousehold } from "@/lib/household-context";
import { sameTagIdSet } from "@/lib/property/tags";

type TagPickerProps = {
  id?: string;
  /** Polymorphic assign target — accepts all five property target types (§1.16). */
  targetType: PropertyTagTargetType;
  targetId: string;
  /**
   * The record's currently-assigned tags (from its read endpoint, §1.19).
   * Drives the initial selection and keeps archived-but-assigned tags visible.
   */
  selectedTags: readonly PropertyTagResponse[];
  /**
   * Invalidate/refetch the owning record after a successful assign. The mutation
   * echoes an empty tag set by design, so chips must repopulate from the GET.
   */
  onAssigned: () => void | Promise<void>;
  disabled?: boolean;
};

/**
 * Tag assignment control. `AssignTags` is a full replace (§1.16): on commit it
 * sends the complete desired `tagIds[]`, not a delta. To avoid a request per
 * keystroke the selection is staged locally and committed when the popover
 * closes; on success the caller refetches the record (the mutation response
 * carries no tags). Mount on every detail screen — project, issue, maintenance
 * plan, maintenance occurrence, history entry.
 */
export function TagPicker({
  id,
  targetType,
  targetId,
  selectedTags,
  onAssigned,
  disabled,
}: TagPickerProps) {
  const { householdId } = useHousehold();
  const t = useTranslations("property.tags.picker");
  const assigned = selectedTags.map((tag) => tag.tagId);
  const [draft, setDraft] = useState<string[]>(assigned);

  const { data } = useQuery(
    listPropertyTagsOptions({ query: { householdId } }),
  );
  const tags = data?.tags ?? [];

  const mutation = useMutation({
    ...assignPropertyTagsMutation(),
    onSuccess: async () => {
      await onAssigned();
      toast.success(t("savedToast"));
    },
    onError: (error) => handleProblem(error as unknown as ProblemDetails),
  });

  const commit = (open: boolean) => {
    if (open) {
      // Re-seed from the record each time it opens so an external refetch wins.
      setDraft(assigned);
      return;
    }
    if (sameTagIdSet(draft, assigned)) return;
    mutation.mutate({
      body: { householdId, targetType, targetId, tagIds: draft },
    });
  };

  // Show the catalog plus the currently-assigned tags (so a since-archived tag
  // stays visible and removable even though the catalog query omits it).
  const options = [
    ...tags,
    ...selectedTags.filter((tag) => !tags.some((o) => o.tagId === tag.tagId)),
  ];

  return (
    <TagMultiSelect
      id={id}
      tags={options}
      value={draft}
      onValueChange={setDraft}
      onOpenChange={commit}
      disabled={disabled || mutation.isPending}
      placeholder={t("placeholder")}
    />
  );
}
