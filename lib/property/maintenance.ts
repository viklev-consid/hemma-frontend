import type { UpcomingOccurrenceItem } from "@/api/generated";

export type OccurrenceReminderGroup = {
  reminderDate: string;
  occurrences: UpcomingOccurrenceItem[];
};

/**
 * Group + sort upcoming occurrences by `effectiveReminderDate` (Property plan
 * §1.18). Snooze shifts *when an occurrence next nags* (`effectiveReminderDate`
 * = `snoozedUntil ?? dueDate`) without moving the real `dueDate`, so the roadmap
 * is ordered by the reminder date while each row still surfaces its own due
 * date.
 */
export function groupOccurrencesByReminderDate(
  occurrences: UpcomingOccurrenceItem[],
): OccurrenceReminderGroup[] {
  const groups = new Map<string, UpcomingOccurrenceItem[]>();

  for (const occurrence of occurrences) {
    const current = groups.get(occurrence.effectiveReminderDate);
    if (current) {
      current.push(occurrence);
    } else {
      groups.set(occurrence.effectiveReminderDate, [occurrence]);
    }
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([reminderDate, groupedOccurrences]) => ({
      reminderDate,
      occurrences: groupedOccurrences.toSorted((left, right) =>
        left.planTitle.localeCompare(right.planTitle),
      ),
    }));
}
