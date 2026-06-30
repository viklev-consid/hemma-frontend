import type { Metadata } from "next";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getTranslations } from "next-intl/server";

import {
  getEconomyAccountBalancesOptions,
  getEconomyBudgetSummaryOptions,
  listEconomyCategoriesOptions,
  listEconomyRecurringBillsOptions,
} from "@/api/generated/@tanstack/react-query.gen";
import { serverClient } from "@/api/server-client";
import { OverviewPage } from "@/components/economy/overview-page";
import { todayAnchorDate } from "@/lib/economy/anchor-date";
import { resolveHouseholdId } from "@/lib/economy/resolve-household-id";
import { createQueryClient } from "@/lib/query-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata.app.economy");
  return { title: t("overview") };
}

/**
 * Economy home — the at-a-glance overview (balances, budget pace, upcoming
 * bills). The first-run gate in the economy layout still applies, so an
 * uninitialized household lands on setup instead.
 *
 * Warms the four reads the overview composes. The budget-summary prefetch may
 * 404 (no budget for the period yet); that's swallowed like the others and the
 * client renders the "set up budget" empty state.
 */
export default async function EconomyOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const queryClient = createQueryClient();
  const householdId = await resolveHouseholdId(slug);

  if (householdId) {
    const anchorDate = todayAnchorDate();
    await Promise.all([
      queryClient
        .prefetchQuery(
          getEconomyAccountBalancesOptions({
            client: serverClient,
            query: { householdId },
          }),
        )
        .catch(() => undefined),
      queryClient
        .prefetchQuery(
          getEconomyBudgetSummaryOptions({
            client: serverClient,
            query: { householdId, anchorDate },
          }),
        )
        .catch(() => undefined),
      queryClient
        .prefetchQuery(
          listEconomyRecurringBillsOptions({
            client: serverClient,
            query: { householdId },
          }),
        )
        .catch(() => undefined),
      queryClient
        .prefetchQuery(
          listEconomyCategoriesOptions({
            client: serverClient,
            query: { householdId },
          }),
        )
        .catch(() => undefined),
    ]);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OverviewPage />
    </HydrationBoundary>
  );
}
