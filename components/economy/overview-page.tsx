"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  FileUpIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import {
  getEconomyAccountBalancesOptions,
  getEconomyBudgetSummaryOptions,
  listEconomyCategoriesOptions,
  listEconomyRecurringBillsOptions,
} from "@/api/generated/@tanstack/react-query.gen";
import type {
  AccountBalanceResponse,
  AccountType,
  CategoryResponse,
  GetBudgetSummaryResponse,
  RecurringBillResponse,
} from "@/api/generated";
import { Money } from "@/components/economy/money";
import { EconomyCardSkeleton } from "@/components/economy/economy-skeletons";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatBudgetPercent } from "@/lib/economy/budget-percent";
import { flattenCategories } from "@/lib/economy/category-tree";
import { formatEconomyDate, formatPeriodRange } from "@/lib/economy/period";
import { todayAnchorDate } from "@/lib/economy/anchor-date";
import {
  confirmableOccurrences,
  RECURRING_BILL_DIRECTION,
} from "@/lib/economy/recurring-bill";
import { useHousehold } from "@/lib/household-context";

/** Account types rendered as balance groups, in display order. */
const ACCOUNT_GROUPS: readonly AccountType[] = ["Spending", "Savings"];
/** How many over-pace categories / upcoming bills to surface before "view all". */
const TOP_N = 5;

/**
 * Economy overview — the at-a-glance landing for `/economy`. Composes three
 * existing reads (account balances, the current period's budget summary, and
 * recurring bills) into a "where do we stand this month" view, plus a quick
 * actions row.
 *
 * Read-only by design: it never ensures/creates a budget the way the budget
 * editor does, so a missing budget surfaces as a "set up budget" CTA rather
 * than a write. Every money value shown is a backend-provided amount — the
 * browser does no money arithmetic (no totals are summed client-side).
 */
export function OverviewPage() {
  const t = useTranslations("economy.overview");
  const { householdId, slug } = useHousehold();
  const economyHref = `/app/h/${slug}/economy`;

  // A "today" anchor selects the current period; the backend resolves the
  // period boundaries (same contract as the budget editor's default).
  const anchorDate = useMemo(() => todayAnchorDate(), []);

  const balancesQuery = useQuery(
    getEconomyAccountBalancesOptions({ query: { householdId } }),
  );
  // Budget summary 404s when no budget exists for the period — that's the
  // "set up budget" empty state, not an error to retry into a card.
  const budgetQuery = useQuery({
    ...getEconomyBudgetSummaryOptions({ query: { householdId, anchorDate } }),
    retry: false,
  });
  const billsQuery = useQuery(
    listEconomyRecurringBillsOptions({ query: { householdId } }),
  );
  const categoriesQuery = useQuery(
    listEconomyCategoriesOptions({ query: { householdId } }),
  );

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h2 className="text-base font-semibold">{t("title")}</h2>
        <p className="text-xs text-muted-foreground">{t("description")}</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <BalancesCard
          isLoading={balancesQuery.isLoading}
          accounts={balancesQuery.data?.accounts ?? []}
          economyHref={economyHref}
        />
        <BudgetPaceCard
          isLoading={budgetQuery.isLoading || categoriesQuery.isLoading}
          summary={budgetQuery.data}
          isError={budgetQuery.isError}
          categories={categoriesQuery.data?.categories ?? []}
          economyHref={economyHref}
        />
        <UpcomingBillsCard
          isLoading={billsQuery.isLoading}
          bills={billsQuery.data?.recurringBills ?? []}
          economyHref={economyHref}
        />
        <QuickActionsCard economyHref={economyHref} />
      </div>
    </div>
  );
}

function BalancesCard({
  isLoading,
  accounts,
  economyHref,
}: {
  isLoading: boolean;
  accounts: AccountBalanceResponse[];
  economyHref: string;
}) {
  const t = useTranslations("economy.overview.balances");

  if (isLoading) return <EconomyCardSkeleton />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{t("title")}</CardTitle>
        {accounts.length > 0 ? (
          <CardAction>
            <Link
              href={`${economyHref}/accounts`}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              {t("view")}
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {accounts.length === 0 ? (
          <div className="grid gap-2 text-center">
            <p className="text-xs text-muted-foreground">{t("empty")}</p>
            <Link
              href={`${economyHref}/accounts`}
              className={`${buttonVariants({ size: "sm", variant: "outline" })} justify-self-center`}
            >
              <PlusIcon />
              {t("emptyAction")}
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {ACCOUNT_GROUPS.map((type) => {
              const group = accounts.filter((account) => account.type === type);
              if (group.length === 0) return null;
              return (
                <div key={type} className="grid gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {type === "Spending" ? t("spending") : t("savings")}
                  </span>
                  <ul className="grid gap-1.5">
                    {group.map((account) => (
                      <li
                        key={account.accountId}
                        className="flex items-center justify-between gap-4"
                      >
                        <span className="truncate text-sm">{account.name}</span>
                        <Money
                          value={account.balance}
                          className="text-sm font-medium"
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BudgetPaceCard({
  isLoading,
  summary,
  isError,
  categories,
  economyHref,
}: {
  isLoading: boolean;
  summary: GetBudgetSummaryResponse | undefined;
  isError: boolean;
  categories: CategoryResponse[];
  economyHref: string;
}) {
  const t = useTranslations("economy.overview.budget");

  const categoryName = useMemo(
    () =>
      new Map(
        flattenCategories(categories).map((f) => [
          f.category.categoryId,
          f.category.name,
        ]),
      ),
    [categories],
  );

  if (isLoading) return <EconomyCardSkeleton />;

  // No budget for this period (404) or a transient failure → CTA. Either way the
  // overview stays read-only: setting up a budget happens on the budget page.
  if (isError || !summary) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 text-center">
            <p className="text-xs text-muted-foreground">{t("empty")}</p>
            <Link
              href={`${economyHref}/budget`}
              className={`${buttonVariants({ size: "sm", variant: "outline" })} justify-self-center`}
            >
              {t("emptyAction")}
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const elapsed = formatBudgetPercent(summary.elapsedPercent);
  const overPace = summary.lines
    .filter((line) => line.isOverPace)
    .sort((a, b) => Number(b.pacePercent) - Number(a.pacePercent));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{t("title")}</CardTitle>
        <CardDescription className="text-xs">
          {formatPeriodRange(summary.periodStartsOn, summary.periodEndsOn)}
        </CardDescription>
        <CardAction>
          <Link
            href={`${economyHref}/budget`}
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            {t("view")}
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3">
          <div className="grid gap-1">
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={elapsed}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.min(Math.max(elapsed, 0), 100)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("elapsed", { elapsed })}
            </p>
          </div>

          {overPace.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("onTrack")}</p>
          ) : (
            <div className="grid gap-1.5">
              <p className="text-xs font-medium text-destructive">
                {t("overPace", { count: overPace.length })}
              </p>
              <ul className="grid gap-1.5">
                {overPace.slice(0, TOP_N).map((line) => (
                  <li
                    key={line.categoryId}
                    className="flex items-center justify-between gap-4"
                  >
                    <span className="truncate text-sm">
                      {categoryName.get(line.categoryId) ?? line.categoryId}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {t("spent", {
                          spent: formatBudgetPercent(line.pacePercent),
                        })}
                      </span>
                      <Money value={line.actual} className="text-sm" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function UpcomingBillsCard({
  isLoading,
  bills,
  economyHref,
}: {
  isLoading: boolean;
  bills: RecurringBillResponse[];
  economyHref: string;
}) {
  const t = useTranslations("economy.overview.upcoming");

  // Flatten every pending occurrence across bills, carrying the bill's name,
  // amount and direction. Sort by due date (ISO strings sort lexically) and
  // surface the soonest few — no date-window math, so server and client agree.
  const upcoming = useMemo(
    () =>
      bills
        .flatMap((bill) =>
          bill.pendingOccurrences.map((occ) => ({
            key: occ.occurrenceId,
            name: bill.name,
            amount: bill.amount,
            direction: bill.direction,
            dueOn: occ.dueOn,
          })),
        )
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    [bills],
  );
  const confirmCount = useMemo(
    () => confirmableOccurrences(bills).length,
    [bills],
  );

  if (isLoading) return <EconomyCardSkeleton />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{t("title")}</CardTitle>
        {confirmCount > 0 ? (
          <CardDescription className="text-xs text-amber-600 dark:text-amber-500">
            {t("needsConfirm", { count: confirmCount })}
          </CardDescription>
        ) : null}
        {upcoming.length > 0 ? (
          <CardAction>
            <Link
              href={`${economyHref}/recurring`}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              {confirmCount > 0 ? t("review") : t("view")}
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {upcoming.length === 0 ? (
          <div className="grid gap-2 text-center">
            <p className="text-xs text-muted-foreground">{t("empty")}</p>
            <Link
              href={`${economyHref}/recurring/new`}
              className={`${buttonVariants({ size: "sm", variant: "outline" })} justify-self-center`}
            >
              <PlusIcon />
              {t("emptyAction")}
            </Link>
          </div>
        ) : (
          <ul className="grid gap-2">
            {upcoming.slice(0, TOP_N).map((occ) => {
              const isIncome =
                occ.direction === RECURRING_BILL_DIRECTION.Income;
              return (
                <li
                  key={occ.key}
                  className="flex items-center justify-between gap-4"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isIncome ? (
                      <ArrowDownLeftIcon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-500" />
                    ) : (
                      <ArrowUpRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <div className="grid min-w-0 gap-0.5">
                      <span className="truncate text-sm">{occ.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {t("due", { date: formatEconomyDate(occ.dueOn) })}
                      </span>
                    </div>
                  </div>
                  <Money value={occ.amount} className="shrink-0 text-sm" />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function QuickActionsCard({ economyHref }: { economyHref: string }) {
  const t = useTranslations("economy.overview.actions");

  const actions = [
    {
      key: "addTransaction",
      href: `${economyHref}/transactions/new`,
      icon: PlusIcon,
    },
    { key: "addBill", href: `${economyHref}/recurring/new`, icon: PlusIcon },
    { key: "import", href: `${economyHref}/import`, icon: FileUpIcon },
    { key: "budget", href: `${economyHref}/budget`, icon: WalletIcon },
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{t("title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.key}
                href={action.href}
                className={`${buttonVariants({ size: "sm", variant: "outline" })} justify-start`}
              >
                <Icon />
                {t(action.key)}
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
