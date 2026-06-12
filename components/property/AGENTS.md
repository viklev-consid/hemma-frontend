# components/property

Property UI is split by surface:

- `projects/` owns project list/detail/forms and project nested collections.
- `maintenance-page.tsx` owns recurring maintenance plans and occurrences.
- `logbook/` owns Phase 6 history entries and the reusable
  `HistoryEntryForm`.

## Logbook Contract

- Use `HistoryEntryForm` for both logbook page create/edit and suggested-history
  intake from projects/maintenance.
- Manual logbook entries clear both source ids and do not attach photos.
- Suggested entries may copy backend-provided `photoRefs` on create only.
- Edit keeps existing photos read-only and intentionally omits `photoRefs` from
  the runtime payload, even though the generated update type currently still
  points at `HistoryEntryRequest`.
- Keep URL filters in `lib/property/logbook-filters.ts`; do not hand-parse
  query strings in the component.
