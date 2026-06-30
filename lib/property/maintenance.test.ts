import { describe, expect, it } from "vitest";

import type { UpcomingOccurrenceItem } from "@/api/generated";

import { groupOccurrencesByReminderDate } from "./maintenance";

function occurrence(
  occurrenceId: string,
  dueDate: string,
  planTitle: string,
  effectiveReminderDate: string = dueDate,
): UpcomingOccurrenceItem {
  return {
    occurrenceId,
    dueDate,
    planTitle,
    planId: `00000000-0000-0000-0000-00000000000${occurrenceId}`,
    householdId: "00000000-0000-0000-0000-000000000099",
    areaId: null,
    areaName: null,
    originalDueDate: dueDate,
    effectiveReminderDate,
    snoozedUntil: null,
    snoozedAt: null,
    snoozeReason: null,
    status: "Upcoming",
    isOverdue: false,
    overdueSince: null,
    daysOverdue: 0,
  };
}

describe("groupOccurrencesByReminderDate", () => {
  it("groups by reminder date and sorts dates chronologically", () => {
    expect(
      groupOccurrencesByReminderDate([
        occurrence("2", "2026-07-02", "Windows"),
        occurrence("1", "2026-07-01", "Filters"),
        occurrence("3", "2026-07-01", "Boiler"),
      ]),
    ).toEqual([
      {
        reminderDate: "2026-07-01",
        occurrences: [
          occurrence("3", "2026-07-01", "Boiler"),
          occurrence("1", "2026-07-01", "Filters"),
        ],
      },
      {
        reminderDate: "2026-07-02",
        occurrences: [occurrence("2", "2026-07-02", "Windows")],
      },
    ]);
  });

  it("groups a snoozed occurrence by its effective reminder date, not its due date", () => {
    // Snoozed until later than its due date → it nags on the reminder date,
    // but its real due date is unchanged.
    const snoozed = occurrence("1", "2026-07-01", "Filters", "2026-07-10");
    const other = occurrence("2", "2026-07-05", "Boiler");

    expect(groupOccurrencesByReminderDate([snoozed, other])).toEqual([
      { reminderDate: "2026-07-05", occurrences: [other] },
      { reminderDate: "2026-07-10", occurrences: [snoozed] },
    ]);
  });
});
