import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TimelinePage } from "@/components/property/timeline/timeline-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("timeline") };
}

export default function PropertyTimelinePage() {
  return <TimelinePage />;
}
