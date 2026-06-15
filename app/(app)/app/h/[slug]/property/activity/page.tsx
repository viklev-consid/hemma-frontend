import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ActivityPage } from "@/components/property/activity/activity-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("activity") };
}

export default function PropertyActivityPage() {
  return <ActivityPage />;
}
