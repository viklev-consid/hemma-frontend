"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { IssueForm } from "@/components/property/issues/issue-form";
import { useHousehold } from "@/lib/household-context";

/**
 * Standalone "report issue" page. Rendered as a normal page (not a forced-open
 * modal) so a direct visit or refresh shows the form in context rather than a
 * dialog floating over a blank route. The shared `<IssueForm/>` navigates to the
 * created issue on success and back to the list on cancel.
 */
export function NewIssuePage() {
  const t = useTranslations("property.issues");
  const tf = useTranslations("property.issues.form");
  const { slug } = useHousehold();
  const { push } = useRouter();

  const listHref = `/app/h/${slug}/property/issues`;

  return (
    <div className="grid max-w-xl gap-5">
      <header className="grid gap-1">
        <h1 className="text-lg font-semibold">{tf("createTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </header>
      <IssueForm
        onSuccess={(issue) => push(`${listHref}/${issue.issueId}`)}
        onCancel={() => push(listHref)}
      />
    </div>
  );
}
