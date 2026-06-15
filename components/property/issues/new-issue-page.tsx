"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { IssueForm } from "@/components/property/issues/issue-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useHousehold } from "@/lib/household-context";

export function NewIssuePage() {
  const t = useTranslations("property.issues");
  const tf = useTranslations("property.issues.form");
  const { slug } = useHousehold();
  const { push } = useRouter();

  const listHref = `/app/h/${slug}/property/issues`;
  const close = () => push(listHref);

  return (
    <Dialog open onOpenChange={(open) => (!open ? close() : undefined)}>
      <DialogContent className="max-h-[min(90vh,48rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tf("createTitle")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <IssueForm
          onSuccess={(issue) => push(`${listHref}/${issue.issueId}`)}
          onCancel={close}
        />
      </DialogContent>
    </Dialog>
  );
}
