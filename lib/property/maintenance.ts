import type { UpcomingOccurrenceItem } from "@/api/generated";

export type OccurrenceDateGroup = {
  dueDate: string;
  occurrences: UpcomingOccurrenceItem[];
};

export function groupOccurrencesByDueDate(
  occurrences: UpcomingOccurrenceItem[],
): OccurrenceDateGroup[] {
  const groups = new Map<string, UpcomingOccurrenceItem[]>();

  for (const occurrence of occurrences) {
    const current = groups.get(occurrence.dueDate);
    if (current) {
      current.push(occurrence);
    } else {
      groups.set(occurrence.dueDate, [occurrence]);
    }
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([dueDate, groupedOccurrences]) => ({
      dueDate,
      occurrences: groupedOccurrences.toSorted((left, right) =>
        left.planTitle.localeCompare(right.planTitle),
      ),
    }));
}
