import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { MaintenancePage } from "@/components/property/maintenance/maintenance-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.property");
  return { title: t("maintenance") };
}

export default function PropertyMaintenancePage() {
  return <MaintenancePage />;
}
