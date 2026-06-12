import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LogbookPage } from "@/components/property/logbook/logbook-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("logbook") };
}

export default async function PropertyLogbookPage() {
  return <LogbookPage />;
}
