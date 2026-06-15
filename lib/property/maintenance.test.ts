import { describe, expect, it } from "vitest";

import type { UpcomingOccurrenceItem } from "@/api/generated";

import { groupOccurrencesByDueDate } from "./maintenance";

function occurrence(
  occurrenceId: string,
  dueDate: string,
  planTitle: string,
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
    effectiveReminderDate: dueDate,
    snoozedUntil: null,
    snoozedAt: null,
    snoozeReason: null,
    status: "Upcoming",
    isOverdue: false,
    overdueSince: null,
    daysOverdue: 0,
  };
}

describe("groupOccurrencesByDueDate", () => {
  it("groups by due date and sorts dates chronologically", () => {
    expect(
      groupOccurrencesByDueDate([
        occurrence("2", "2026-07-02", "Windows"),
        occurrence("1", "2026-07-01", "Filters"),
        occurrence("3", "2026-07-01", "Boiler"),
      ]),
    ).toEqual([
      {
        dueDate: "2026-07-01",
        occurrences: [
          occurrence("3", "2026-07-01", "Boiler"),
          occurrence("1", "2026-07-01", "Filters"),
        ],
      },
      {
        dueDate: "2026-07-02",
        occurrences: [occurrence("2", "2026-07-02", "Windows")],
      },
    ]);
  });
});
