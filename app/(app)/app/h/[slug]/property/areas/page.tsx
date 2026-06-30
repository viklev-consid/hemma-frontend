import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AreasPage } from "@/components/property/areas-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("areas") };
}

export default async function PropertyAreasPage() {
  return <AreasPage />;
}
