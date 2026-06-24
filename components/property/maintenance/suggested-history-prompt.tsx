"use client";

import { useState } from "react";
import { CheckCircle2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import type { SuggestedHistoryEntryResponse } from "@/api/generated";
import { HistoryEntryForm } from "@/components/property/logbook/history-entry-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateOnly } from "@/lib/property/dates";

export function SuggestedHistoryPrompt({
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
