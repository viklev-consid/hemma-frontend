import type {
  RecurringBillDirection,
  RecurringBillOccurrenceResponse,
  RecurringBillOccurrenceState,
  RecurringBillResponse,
  RecurringBillType,
} from "@/api/generated";

/**
 * Recurring-bill enum catalogs. PascalCase to match the backend enums exactly;
 * `as const satisfies Record<...>` makes a backend rename surface as a
 * TypeScript error at every call site instead of a silently broken guard.
 * Mirrors the `TRANSFER_MODE` pattern in `lib/economy/transfer.ts`.
 */
export const RECURRING_BILL_TYPE = {
  Fixed: "Fixed",
  Estimated: "Estimated",
} as const satisfies Record<RecurringBillType, RecurringBillType>;

export const RECURRING_BILL_DIRECTION = {
  Expense: "Expense",
  Income: "Income",
} as const satisfies Record<RecurringBillDirection, RecurringBillDirection>;

export const OCCURRENCE_STATE = {
  Pending: "Pending",
  Posted: "Posted",
  Confirmed: "Confirmed",
  Skipped: "Skipped",
  Paused: "Paused",
} as const satisfies Record<
  RecurringBillOccurrenceState,
  RecurringBillOccurrenceState
>;

/**
 * A confirmable occurrence flattened out of the bills list — carries enough
 * context (bill id + name) to render an inbox row and submit a confirm without
 * a second lookup.
 */
export type ConfirmableOccurrence = {
  recurringBillId: string;
  billName: string;
  /** The pending occurrence the confirm targets. */
  occurrenceId: string;
  dueOn: string;
  /** The estimate's amount, used as the confirm input's default. */
  amount: RecurringBillResponse["amount"];
  occurrence: RecurringBillOccurrenceResponse;
};

/**
 * The confirmation-inbox source, derived client-side from the same
 * `listEconomyRecurringBills` response (there is no separate occurrence
 * endpoint). The confirmable set = `Pending` occurrences on `Estimated` bills.
 *
 * Estimated bills no longer post a placeholder transaction up front: a pending
 * occurrence carries an `occurrenceId` and a null `transactionId` until it is
 * confirmed. So the gate is `state === Pending` — confirming sends the
 * `occurrenceId`, not a transaction id.
 */
export function confirmableOccurrences(
  bills: RecurringBillResponse[],
): ConfirmableOccurrence[] {
  return bills.flatMap((bill) =>
    bill.type === RECURRING_BILL_TYPE.Estimated
      ? bill.pendingOccurrences
          .filter((occ) => occ.state === OCCURRENCE_STATE.Pending)
          .map((occ) => ({
            recurringBillId: bill.recurringBillId,
            billName: bill.name,
            occurrenceId: occ.occurrenceId,
            dueOn: occ.dueOn,
            amount: bill.amount,
            occurrence: occ,
          }))
      : [],
  );
}
