import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { NewIssuePage } from "@/components/property/issues/new-issue-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("issueNew") };
}

export default function PropertyNewIssuePage() {
  return <NewIssuePage />;
}
