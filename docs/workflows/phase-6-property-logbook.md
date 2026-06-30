# Phase 6 Property Logbook

Phase 6 landed the Property history/logbook surface at
`/app/h/[slug]/property/logbook`.

## End State

- `components/property/logbook/logbook-page.tsx` owns the list surface.
- `components/property/logbook/history-entry-form.tsx` is the reusable create/edit
  form used by the logbook page and by project/maintenance suggested-history
  prompts.
- URL filters use `nuqs` through `lib/property/logbook-filters.ts`:
  `?year=`, `?areaId=`, and `?type=` (the free-text `?area=` became an `areaId`
  select in Phase 7).
- Pure form/source/photo helpers live in `lib/property/logbook.ts` and are
  covered by `lib/property/logbook.test.ts`.

## Contract Decisions

- Manual entries are text-only. The form clears both source ids when `type` is
  `Manual`.
- `Project` entries require `sourceProjectId` and clear
  `sourceMaintenanceOccurrenceId`.
- `Maintenance` entries require `sourceMaintenanceOccurrenceId` and clear
  `sourceProjectId`.
- Create submits suggestion `photoRefs` when present. Standalone manual create
  submits an empty `photoRefs` array; there is no standalone upload flow in v1.
- Edit reuses the form fields but does not submit `photoRefs` at runtime. The
  current generated type still models update as `HistoryEntryRequest`, so the
  implementation casts the photo-less body after building it. This keeps the UI
  aligned with the backend contract recorded in the phase plan: update changes
  details only, existing photos remain read-only.
- History photo thumbnails are loaded through the BFF proxy route:
  `/api/proxy/v1/property/history/{historyEntryId}/photos/{blobKey}/content`.
- Query invalidation targets the `listPropertyHistory` query family so filtered
  lists refresh after create, edit, or delete.

## Suggestion Intake

Project completion and maintenance occurrence completion already receive
`suggestedHistoryEntry` from the backend. Their prompts now open the reusable
logbook form prefilled with the suggestion and dismiss the prompt after a
successful create.

## Verification

Initial implementation verification:

- `pnpm test --run lib/property/logbook.test.ts`
- `pnpm typecheck`
- `pnpm lint`

`pnpm lint` exits successfully with the pre-existing TanStack Table React
Compiler warnings in admin/household table components.
