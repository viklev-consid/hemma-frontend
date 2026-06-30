"use client";

import { CheckIcon, TagIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import type { PropertyTagResponse } from "@/api/generated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { visibleTagOptions } from "@/lib/property/tags";

type TagMultiSelectProps = {
  id?: string;
  /** Full tag catalog (non-archived; the caller may include archived). */
  tags: readonly PropertyTagResponse[];
  /** Currently selected tag ids. */
  value: readonly string[];
  /** Called with the next id set whenever an option is toggled. */
  onValueChange: (tagIds: string[]) => void;
  /** Fired when the popover opens/closes — used to commit on close. */
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  ariaInvalid?: boolean;
  /** Trigger label when nothing is selected. */
  placeholder?: string;
};

/**
 * Presentational multi-select over the household tag catalog (Popover +
 * Command). Shared by `TagPicker` (assignment) and the list tag filters.
 * Options come from `visibleTagOptions` so an already-selected archived tag
 * stays toggleable while archived tags are otherwise hidden (§1.16).
 */
export function TagMultiSelect({
  id,
  tags,
  value,
  onValueChange,
  onOpenChange,
  disabled,
  ariaInvalid,
  placeholder,
}: TagMultiSelectProps) {
  const t = useTranslations("property.tags.picker");
  const options = visibleTagOptions(tags, value);
  const selected = new Set(value);
  const selectedTags = options.filter((tag) => selected.has(tag.tagId));

  const toggle = (tagId: string) => {
    onValueChange(
      selected.has(tagId)
        ? value.filter((id) => id !== tagId)
        : [...value, tagId],
    );
  };

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={ariaInvalid}
            className="h-auto min-h-9 w-full justify-start gap-1.5 px-3 font-normal"
          >
            <TagIcon className="shrink-0 text-muted-foreground" />
            {selectedTags.length === 0 ? (
              <span className="text-muted-foreground">
                {placeholder ?? t("placeholder")}
              </span>
            ) : (
              <span className="flex flex-wrap gap-1">
                {selectedTags.map((tag) => (
                  <Badge key={tag.tagId} variant="secondary">
                    {tag.name}
                  </Badge>
                ))}
              </span>
            )}
          </Button>
        }
      />
      <PopoverContent className="w-(--anchor-width) p-0" align="start">
        <Command>
          <CommandInput placeholder={t("search")} />
          <CommandList>
            <CommandEmpty>{t("empty")}</CommandEmpty>
            <CommandGroup>
              {options.map((tag) => (
                <CommandItem
                  key={tag.tagId}
                  value={tag.name}
                  onSelect={() => toggle(tag.tagId)}
                >
                  <CheckIcon
                    className={cn(
                      "shrink-0",
                      selected.has(tag.tagId) ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="truncate">{tag.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
