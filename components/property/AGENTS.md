# components/property

Property UI is split by surface:

- `projects/` owns project list/detail/forms and project nested collections.
- `maintenance-page.tsx` owns recurring maintenance plans and occurrences.
- `logbook/` owns Phase 6 history entries and the reusable
  `HistoryEntryForm`.
- `areas-page.tsx` owns the Areas management surface; `area-picker.tsx` and
  `area-form-dialog.tsx` are the shared area input + create/rename dialog.

## Areas Contract (Phase 7)

The free-text `area` string was replaced by an `areaId: Guid?` reference plus a
server-resolved `areaName`. Every area-bearing surface follows the same rule:

- **Writes** use `AreaPicker` (the `areaId` field), never a text input. It is
  mounted on the project, maintenance-plan, occurrence-promote, and history
  forms. Send `null` when cleared.
- **Display** renders `record.areaName ?? "—"` directly — do **not** build an
  `areaId → name` resolution cache; the backend populates `areaName` on every
  read. `AreaPicker` is the _only_ place that queries the areas catalog, and
  only for its option list.
- **Pickers hide archived areas** but keep an already-selected since-archived
  value visible (pass `selectedAreaName`). Pass `showCreate={false}` +
  `noneLabel` to reuse `AreaPicker` as a list filter.
- Areas are archived (never deleted) and reorderable (Up/Down). Names are
  unique case-insensitive per household — let the backend 409/422 surface as a
  field error; do not pre-validate uniqueness.
- List filters use `areaId` (a Guid), not free text. Keep them in
  `lib/property/*-filters.ts`.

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
