"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  getEconomyAccountBalancesQueryKey,
  listEconomyAccountsOptions,
  listEconomyCategoriesOptions,
  listEconomyTransactionsQueryKey,
  listHouseholdMembersOptions,
  updateEconomyTransactionMutation,
} from "@/api/generated/@tanstack/react-query.gen";
import type { TransactionKind, TransactionResponse } from "@/api/generated";
import { zUpdateTransactionRequest } from "@/api/generated/zod.gen";
import {
  handleProblem,
  mapProblemToFieldErrors,
  type ProblemDetails,
} from "@/api/problems";
import { MoneyInput } from "@/components/economy/money";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { flattenCategories } from "@/lib/economy/category-tree";
import { isValidMoneyAmount, toMoneyRequest } from "@/lib/economy/money";
import { payerOptionsFromMembers } from "@/lib/economy/payer";
import { useHousehold } from "@/lib/household-context";

// Sentinel values for the optional selects — Base UI Select can't hold "" as a
// real value, so we map these back to `null` on submit. Mirrors the create form.
const NONE = "__none__";

// Expense/Income only — same as the create form. Transfer legs aren't editable
// through this endpoint (the backend returns 409), so `Transfer` is never an
// option here even though the response type allows it.
const TRANSACTION_KINDS = [
  "Expense",
  "Income",
] as const satisfies readonly TransactionKind[];

// The editable subset of `TransactionKind` — the form's `kind` field never
// holds `Transfer` (transfer legs aren't editable here).
type EditableKind = (typeof TRANSACTION_KINDS)[number];

type EditTransactionFormProps = {
  slug: string;
  transaction: TransactionResponse;
  onCancel?: () => void;
  onSuccess?: () => void;
};

/**
 * Edit form for an existing transaction. Explicit variant of the create form
 * (no receipt — receipts aren't editable through `PUT`; the update is full
 * replacement of the seven editable fields). Prefilled from the row's
 * `TransactionResponse`, so there is no single-transaction fetch on open.
 */
export function EditTransactionForm({
  slug,
  transaction,
  onCancel,
  onSuccess,
}: EditTransactionFormProps) {
  const t = useTranslations("economy.transactions.record");
  const te = useTranslations("economy.transactions.edit");
  const queryClient = useQueryClient();
  const { householdId } = useHousehold();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const accountsQuery = useQuery(
    listEconomyAccountsOptions({ query: { householdId } }),
  );
  const categoriesQuery = useQuery(
    listEconomyCategoriesOptions({ query: { householdId } }),
  );
  const membersQuery = useQuery(
    listHouseholdMembersOptions({ path: { householdRef: slug } }),
  );

  const accounts = accountsQuery.data?.accounts ?? [];
  const flatCategories = flattenCategories(
    categoriesQuery.data?.categories ?? [],
  );
  const payerOptions = payerOptionsFromMembers(
    membersQuery.data?.members ?? [],
  );

  const updateMutation = useMutation({
    ...updateEconomyTransactionMutation(),
    onError: (error) => {
      const problem = error as unknown as ProblemDetails;
      const errors = mapProblemToFieldErrors(problem);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return;
      }
      // Business errors (e.g. 409 on a transfer leg, 404) surface as a toast.
      handleProblem(problem);
    },
  });

  // `kind` is constrained to Expense/Income; a Transfer leg can't be edited
  // here, so falling back to Expense is harmless (the submit would 409 anyway).
  const initialKind: EditableKind =
    transaction.kind === "Income" ? "Income" : "Expense";

  const form = useForm({
    defaultValues: {
      // MoneyDto.amount is a runtime number despite its string type — coerce
      // before it reaches the string-based MoneyInput.
      amount: String(transaction.amount.amount),
      kind: initialKind,
      accountId: transaction.accountId,
      categoryId: transaction.categoryId ?? NONE,
      occurredOn: transaction.occurredOn,
      note: transaction.note ?? "",
      payerId: transaction.payerId ?? NONE,
    },
    onSubmit: async ({ value }) => {
      setFieldErrors({});
      if (!isValidMoneyAmount(value.amount)) {
        setFieldErrors({ amount: t("amount.label") });
        return;
      }
      if (!value.accountId) {
        setFieldErrors({ accountId: t("account.placeholder") });
        return;
      }

      const parsed = zUpdateTransactionRequest.safeParse({
        householdId,
        accountId: value.accountId,
        categoryId: value.categoryId === NONE ? null : value.categoryId,
        amount: toMoneyRequest(value.amount),
        occurredOn: value.occurredOn,
        note: value.note.trim() || null,
        kind: value.kind,
        payerId: value.payerId === NONE ? null : value.payerId,
      });
      if (!parsed.success) {
        setFieldErrors({ amount: t("amount.label") });
        return;
      }

      try {
        await updateMutation.mutateAsync({
          path: { transactionId: transaction.transactionId },
          body: parsed.data,
        });
      } catch {
        // updateMutation.onError already surfaced the problem.
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: listEconomyTransactionsQueryKey({ query: { householdId } }),
        }),
        queryClient.invalidateQueries({
          queryKey: getEconomyAccountBalancesQueryKey({
            query: { householdId },
          }),
        }),
      ]);
      toast.success(te("saved"));
      onSuccess?.();
    },
  });

  return (
    <form
      className="grid max-w-xl gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="amount">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.amount)}>
              <FieldLabel htmlFor={field.name}>{t("amount.label")}</FieldLabel>
              <FieldContent>
                <MoneyInput
                  id={field.name}
                  value={field.state.value}
                  onValueChange={field.handleChange}
                  aria-invalid={Boolean(fieldErrors.amount)}
                />
                <FieldError>{fieldErrors.amount}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="kind">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>{t("kind.label")}</FieldLabel>
              <FieldContent>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    if (value) field.handleChange(value as EditableKind);
                  }}
                >
                  <SelectTrigger id={field.name}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRANSACTION_KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {t(`kind.${kind}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="accountId">
          {(field) => (
            <Field data-invalid={Boolean(fieldErrors.accountId)}>
              <FieldLabel htmlFor={field.name}>{t("account.label")}</FieldLabel>
              <FieldContent>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    if (value) field.handleChange(value);
                  }}
                >
                  <SelectTrigger
                    id={field.name}
                    aria-invalid={Boolean(fieldErrors.accountId)}
                  >
                    <SelectValue placeholder={t("account.placeholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {accounts.map((account) => (
                      <SelectItem
                        key={account.accountId}
                        value={account.accountId}
                      >
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{fieldErrors.accountId}</FieldError>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="categoryId">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t("category.label")}
              </FieldLabel>
              <FieldContent>
                <Select
                  value={field.state.value}
                  onValueChange={(value) => {
                    if (value) field.handleChange(value);
                  }}
                >
                  <SelectTrigger id={field.name}>
                    <SelectValue placeholder={t("category.placeholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("category.none")}</SelectItem>
                    {flatCategories.map(({ category, depth }) => (
                      <SelectItem
                        key={category.categoryId}
                        value={category.categoryId}
                      >
                        {`${"  ".repeat(depth)}${category.name}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="occurredOn">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>
                {t("occurredOn.label")}
              </FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  type="date"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <form.Field name="note">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>{t("note.label")}</FieldLabel>
              <FieldContent>
                <Input
                  id={field.name}
                  type="text"
                  value={field.state.value}
                  placeholder={t("note.placeholder")}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </FieldContent>
            </Field>
          )}
        </form.Field>

        {payerOptions.length > 0 ? (
          <form.Field name="payerId">
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>{t("payer.label")}</FieldLabel>
                <FieldContent>
                  <Select
                    value={field.state.value}
                    onValueChange={(value) => {
                      if (value) field.handleChange(value);
                    }}
                  >
                    <SelectTrigger id={field.name}>
                      <SelectValue placeholder={t("payer.placeholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t("payer.none")}</SelectItem>
                      {payerOptions.map((payer) => (
                        <SelectItem key={payer.userId} value={payer.userId}>
                          {payer.displayName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FieldContent>
              </Field>
            )}
          </form.Field>
        ) : null}
      </FieldGroup>

      <div className="flex gap-2">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="submit"
              disabled={isSubmitting || updateMutation.isPending}
            >
              {isSubmitting || updateMutation.isPending
                ? te("submitting")
                : te("submit")}
            </Button>
          )}
        </form.Subscribe>
        <Button type="button" variant="ghost" onClick={() => onCancel?.()}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
