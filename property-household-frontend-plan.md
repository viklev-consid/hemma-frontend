# Property — Household Frontend Implementation Plan

> Master plan for the frontend representation of the backend **Property** module
> (`/v1/property`). Mirrors the structure and conventions of the Economy module
> (`economy-household-frontend-plan.md` + `docs/workflows/phase-*.md`).
>
> **Audience:** the implementing agent. Every phase below is meant to be buildable
> with no open question marks. Read the "Global rules" section first — it is
> assumed by every phase.

---

## 0. Context & ground truth

The backend shipped a household-scoped Property surface. The OpenAPI spec was
synced (`pnpm api:sync`) and the client regenerated (`pnpm api:generate`). All
31 endpoints, their types, zod schemas, and React Query hooks are already present
in `api/generated/` — **do not hand-edit generated files.**

The feature has three areas:

1. **Projects** — renovation/improvement projects with tasks, links, attachments,
   a status lifecycle, and an Economy-linked budget snapshot.
2. **Maintenance** — recurring maintenance plans that materialize dated
   occurrences; occurrences can be completed, skipped, or promoted to a project.
3. **Logbook (History)** — a dated record of completed work, optionally seeded
   from project completion / maintenance completion ("suggested history entry"),
   with photos.

### Decisions already made (do not re-litigate)

| Decision              | Choice                                                                                            | Rationale                                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Permission gating** | Gate on real strings `property.data.read` / `property.data.write` via `useHasHouseholdPermission` | Backend **confirmed** these are returned per household in `/v1/households/my`. In v1 both owners and members receive both grants, so it's functionally membership-equal today but future-proof and matches the `constants-vs-magic-strings` convention. |
| **Task reorder UX**   | Up / Down buttons (no DnD library)                                                                | Respects `docs/tech-choices.md`; no new dependency; accessible. Sends the **complete** task-id set.                                                                                                                                                     |
| **Scope**             | Full feature set, phased (Phases 1–6)                                                             | Build all three areas sequentially.                                                                                                                                                                                                                     |

---

## 1. Global rules (apply to every phase)

### 1.1 Routing & shell

- Property lives under the household shell, parallel to Economy:
  **`app/(app)/app/h/[slug]/property/`**.
- The `[slug]` is the household **slug**, never the GUID. The shell layout at
  `app/(app)/app/h/[slug]/layout.tsx` already prefetches `listMyHouseholdsOptions()`
  and `getHouseholdOptions()` and mounts `HouseholdProvider`, so inside Property
  components `useHousehold()` returns `{ householdId, slug, name, role, accessMode }`.
- New `property/layout.tsx` is a **server component** that:
  1. `const { slug } = await params;`
  2. `const householdId = await resolveHouseholdId(slug);` (reuse
     `lib/economy/resolve-household-id.ts` — it is generic, not economy-specific;
     **do not** copy it, import it).
  3. Prefetch the route-critical first-paint query with
     `client: serverClient, query: { householdId }`, wrapped in `.catch(() => undefined)`.
  4. Return `<HydrationBoundary state={dehydrate(queryClient)}><PropertyShell slug={slug}>{children}</PropertyShell></HydrationBoundary>`.
- Use `createQueryClient()` from `lib/query-client.ts` in the server layout.

### 1.2 Household scoping (CRITICAL — every endpoint)

Every Property endpoint is household-scoped. The generated client splits where
`householdId` goes per operation — **follow the generated signature exactly**:

- **Reads (GET)**: `householdId` is a **query** param → `query: { householdId, ...filters }`.
- **Mutations with a JSON body** (create/update/status/complete/skip/promote/
  add-task/add-link/reorder): `householdId` is a field **inside the body** →
  `body: { householdId, ... }`.
- **Deletes & deactivate**: `householdId` is a **query** param →
  `path: { ... }, query: { householdId }`.
- **Attachment upload** (`addPropertyProjectAttachment`): `householdId` is a
  **query** param, the file is the multipart body →
  `path: { projectId }, query: { householdId }, body: { file }`.
  (This differs from Economy receipts, where householdId was in the body. Match
  the generated `AddPropertyProjectAttachmentData` type.)

Get `householdId` from `useHousehold()` in client components. Never read it from
the URL or hard-code it.

### 1.3 Permissions

Backend **confirmed**: `/v1/households/my` returns `property.data.read` and
`property.data.write` in each household item's `permissions` array (v1: every
member gets both). Gate on the real strings — same model as Economy
(`economy.data.read/write`).

- Add `PROPERTY_PERMISSION` to the shared `lib/household-permission-strings.ts`
  alongside `HOUSEHOLD_PERMISSION`:
  ```ts
  export const PROPERTY_PERMISSION = {
    Read: "property.data.read",
    Write: "property.data.write",
  } as const;
  ```
- Read views: gate on `useHasHouseholdPermission(householdId, PROPERTY_PERMISSION.Read)`.
  Write affordances (create/edit/delete/status/complete/skip/promote/upload):
  gate on `PROPERTY_PERMISSION.Write`. Use the subscribing hook in render; the
  non-hook `hasHouseholdPermission(qc, ...)` in event handlers (per `lib/AGENTS.md`).
- For sidebar / cross-app gates that must also pass `PlatformOverride` admins,
  use `useCanInActiveHousehold(PROPERTY_PERMISSION.Read)` (see
  `lib/active-household-permissions.ts`) rather than a raw `<Can inHousehold=...>`.
- A thin `lib/property/use-can-write-property.ts` wrapping
  `useHasHouseholdPermission(householdId, PROPERTY_PERMISSION.Write)` is optional
  sugar — keep all write buttons going through one helper so a future
  owner-only split is a one-file change. Do **not** sprinkle raw strings in
  components.

### 1.4 Enums — use the generated types (now IN the spec)

Backend **fixed** this: the enums are now first-class OpenAPI schemas, so codegen
emits literal-union types in `api/generated/types.gen.ts` and `z.enum`s in
`api/generated/zod.gen.ts`. **Use these directly — do not hand-roll string
constants.** Confirmed generated identifiers:

| Concept           | Type (types.gen.ts)           | Zod (zod.gen.ts)               | Values                              |
| ----------------- | ----------------------------- | ------------------------------ | ----------------------------------- |
| Project status    | `ProjectStatus`               | `zProjectStatus`               | `Planning` `Active` `OnHold` `Done` |
| Task status       | `ProjectTaskStatus`           | `zProjectTaskStatus`           | `Todo` `Doing` `Done`               |
| Recurrence unit   | `MaintenanceRecurrenceUnit`   | `zMaintenanceRecurrenceUnit`   | `Month` `Year`                      |
| Occurrence status | `MaintenanceOccurrenceStatus` | `zMaintenanceOccurrenceStatus` | `Upcoming` `Done` `Skipped`         |
| History type      | `HistoryEntryType`            | `zHistoryEntryType`            | `Project` `Maintenance` `Manual`    |

The relevant request/response fields now reference these (so `ProjectRequest.status`
is typed `ProjectStatus`, etc.), and the list query params are typed too
(`GET /v1/property/projects?status=`, `GET /v1/property/history?type=`).

`lib/property/enums.ts` is still useful but **only** for presentation glue, not
truth: an **ordered array** per enum for select options (the union type doesn't
imply order) and a **label map** keyed to i18n message ids. Derive the arrays
from the generated `z*.enum` `.options` / `.enum` where convenient so a backend
value addition surfaces as a TS error. Selects must only offer generated enum
values — the backend returns **422** on anything else.

### 1.5 Money

- Reuse the Economy money utilities — they are generic over `MoneyDto`-shaped
  objects (`{ amount, currency }`):
  - Display: `formatMoney(money)` and the `<Money value={...} />` component.
  - Input: `<MoneyInput />` + `toMoneyRequest(amount)` / `isValidMoneyAmount`.
- `MoneyDto.amount` is `number | string`; never do arithmetic in the browser —
  the backend computes budget totals (`GetProjectBudgetResponse` already returns
  `linkedTotal` / `remaining`).
- Default currency is `SEK` via `ECONOMY_CURRENCY`. If Property should not depend
  on `lib/economy/*`, copy these two tiny modules into `lib/property/money.ts`
  and `components/property/money.tsx` instead — **decide once and be consistent**
  (recommended: import from economy to avoid drift; flag in the PR if that
  coupling is unwanted).

### 1.6 Dates (DateOnly vs DateTimeOffset)

- `targetStartDate`, `targetEndDate`, `dueDate`, `anchorDate`, history `date`,
  task `dueDate` are **DateOnly** → send/expect `"YYYY-MM-DD"` strings (no time,
  no timezone). Use a plain `<input type="date">` (its value is already
  `YYYY-MM-DD`) or `react-day-picker` formatting to `yyyy-MM-dd` with
  `date-fns/format`. **Never** call `toISOString()` (it adds time + shifts TZ).
- `completedAt` is a **DateTimeOffset** → full ISO timestamp string, read-only in
  the UI (display only; backend stamps it).
- Display dates with a fixed locale (`"sv-SE"`) to avoid hydration mismatch —
  follow the Economy `ECONOMY_LOCALE` precedent. Add `lib/property/dates.ts` with
  `formatDateOnly(value)` and `toDateOnly(date)` helpers.

### 1.7 Forms

- TanStack Forms + generated zod schemas + generated mutation hooks + the
  ProblemDetails mapper (`api/problems.ts`). Never write per-form error handling.
- Validate fields with the generated `z*Request` schemas (e.g.
  `zProjectRequest`, `zMaintenancePlanRequest`, `zHistoryEntryRequest`). These now
  **do** enforce enum membership (the schemas reference `zProjectStatus` etc.), so
  invalid enum strings fail client-side. Still drive select options from the
  ordered arrays in `lib/property/enums.ts` so the UI only ever offers valid values.
- Map **400 (validation)** → field errors; **409/404/422** → toast; **401** →
  handled globally. The mapper already does this; just wire `onError`.

### 1.8 Mutations & cache invalidation

- On success, `queryClient.invalidateQueries()` for every affected list/detail key.
  Concretely:
  - Project create/update/delete/status → invalidate `listPropertyProjectsQueryKey({ query: { householdId } })` and, for update/status, `getPropertyProjectQueryKey({ path: { projectId }, query: { householdId } })`.
  - Task add/update/delete/reorder → invalidate `getPropertyProjectQueryKey(...)` (tasks are nested in the full project) **and** `getPropertyProjectTasksQueryKey(...)`.
  - Link/attachment add/remove → invalidate `getPropertyProjectQueryKey(...)`.
  - Status → Done → also surface `suggestedHistoryEntry` (see §1.9); invalidate budget key.
  - Plan create/update/delete/deactivate → `listPropertyMaintenancePlansQueryKey({ query: { householdId } })` and `getPropertyMaintenancePlanQueryKey(...)`.
  - Occurrence complete/skip/promote → `listPropertyUpcomingMaintenanceOccurrencesQueryKey({ query: { householdId } })`; promote also invalidates `listPropertyProjectsQueryKey(...)`.
  - History create/update/delete → `listPropertyHistoryQueryKey({ query: { householdId } })`.
- Reorder requires the **complete** task-id set (subset → 400). Always send all ids.

### 1.9 Suggested history entries (draft, not persisted)

- `changePropertyProjectStatus` → `Done`, and `completePropertyMaintenanceOccurrence`,
  return a `suggestedHistoryEntry` (`SuggestedHistoryEntryResponse`). This is a
  **draft only** — nothing is saved server-side.
- UX: after the mutation succeeds, if `suggestedHistoryEntry != null`, show a
  non-blocking prompt ("Add this to your logbook?") that opens the history-create
  form **pre-filled** from the suggestion (date, title, area, cost, type,
  `sourceProjectId` / `sourceMaintenanceOccurrenceId`, and `photoRefs` →
  `HistoryPhotoRefRequest[]`). The user confirms to actually `createPropertyHistoryEntry`.
- Do not auto-create. Dismissing the prompt simply drops the draft.

### 1.10 Attachments & photos (no public URLs)

- Responses never include public URLs. Content is fetched through protected
  endpoints that ride the BFF proxy (cookie-authenticated):
  - Project attachment: `GET /v1/property/projects/{projectId}/attachments/{attachmentId}/content?householdId=...`
  - History photo: `GET /v1/property/history/{historyEntryId}/photos/{blobKey}/content?householdId=...`
- The proxy at `app/api/proxy/[...path]/route.ts` forwards the session cookie and
  streams the response, so an `<img>`/download link can point **directly at the
  proxy path**:
  `/api/proxy/v1/property/projects/${projectId}/attachments/${attachmentId}/content?householdId=${householdId}`.
  No need to blob-fetch in JS for display. (Confirm content-type is forwarded —
  the proxy already lists `content-type` in forwarded headers.)
- Upload constraints to enforce client-side **before** mutate (mirror
  `lib/economy/receipt.ts` → create `lib/property/attachment.ts`):
  - Allowed types: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`.
  - Max size: **10 MB**.
  - On violation, show a toast and abort; the backend returns 422 otherwise.
- Logbook photos are created from existing blob refs (`HistoryPhotoRefRequest`
  = `{ container, key }`), typically copied from a suggested history entry's
  `photoRefs`. The backend copies the blob, so deleting the source project
  attachment does not break the history photo. History **update** does NOT accept
  `photoRefs` — photos are attach-on-create only.

### 1.11 Field limits (enforce in UI + zod)

| Field                                   | Max  |
| --------------------------------------- | ---- |
| Project / plan / history **title/name** | ~160 |
| **area**                                | 100  |
| **description**                         | 2000 |
| project **notes**                       | 4000 |
| occurrence **notes**                    | 2000 |

The generated `z*Request` schemas should already encode these (verify); add
`maxLength` to inputs and show counts where helpful.

### 1.12 i18n

- Create `messages/en/property.json` and register it in `messages/en/index.ts`
  (import + add to the `messages` object, alphabetical-ish like the others).
- Namespace mirrors economy: `property.shell.nav.*`, `property.projects.*`,
  `property.maintenance.*`, `property.logbook.*`, plus enum label maps
  (`property.enums.projectStatus.Planning`, etc.).
- Add `app.shell.orgProperty` (or reuse the existing nav label scheme) for the
  sidebar entry — see §1.13.

### 1.13 Sidebar navigation

- Edit `components/app-shell/household-nav.tsx`. Add a `PROPERTY_NAV_ITEMS` array
  and a second collapsible `<SidebarMenuItem>` modeled exactly on the Economy
  block (icon from `lucide-react` — e.g. `HouseIcon` / `WrenchIcon`, a
  `propertyOpen` state, `isPropertyRoute` derived from `pathname`).
- Sub-items (Phase order): `projects`, `maintenance`, `logbook`.

### 1.14 Verification per phase (from AGENTS.md)

After each phase: `pnpm typecheck` && `pnpm lint`; `pnpm test --run` if tests
touch the area; `npx -y react-doctor@latest . --verbose --diff` for UI changes
(no score regression); `pnpm build` when layouts/routes change. The
`permission-review` skill applies because permission-gated UI changes.

### 1.16 Areas & Tags resolution (Phases 7+ — backend Phase 5)

Backend turned the free-text `area` string into an `areaId: Guid?` reference, and
added household-scoped **Tags**. Rules governing everything downstream (all
**re-confirmed against the synced client, 2026-06-15**):

- **`areaName` IS populated server-side (resolved 2026-06-15).** Earlier guidance
  said it was always null and that we needed a client-side `areaId → name` cache —
  **that is no longer true.** The backend now rides `areaName` along with `areaId`
  on every area-bearing response (projects, issues, maintenance plans/occurrences,
  history, timeline, upcoming occurrences). → **Render `record.areaName` directly.
  Do NOT build `lib/property/areas.ts` `useAreaMap` / `useAreaName` resolution
  cache** (the original Phase 7 WS7.2/WS7.5 plan is obsolete on this point). The
  field is still typed `null | string`, so keep a `?? "—"`/"No area" fallback for
  the genuinely-unset case.
- **Pickers filter archived by default.** Areas and Tags are _archived_, never
  deleted (`isArchived`); the areas/tags list queries take `includeArchived?`. The
  `AreaPicker` / `TagPicker` show only non-archived options **plus** the
  currently-selected value even if it was since archived (so editing an old record
  doesn't silently drop its area). Management screens pass `includeArchived: true`,
  and **un-archive via the dedicated endpoints** `POST …/areas/{id}/unarchive` /
  `POST …/tags/{id}/unarchive` (the create/update request bodies — `PropertyAreaRequest`
  / `PropertyTagRequest` — carry no `isArchived` field; archive/unarchive are
  separate commands).
- **Areas are reorderable** (not in the original summary): `reorderPropertyAreas`
  (POST `/areas/reorder`, body `{ householdId, areaIds[] }`) + `sortOrder` on
  `PropertyAreaResponse`. Areas management needs an order control (reuse the
  project-task Up/Down pattern, § Phase 3). **Tags are not reorderable.**
- **Names are unique case-insensitive per household** — surface the backend's
  409/422 as a field error on create/rename, don't pre-validate uniqueness
  client-side.
- **`AssignTags` is a full replace** (`PUT /v1/property/tags/assignments`). The
  request body's `tagIds[]` is the _complete desired set_, not a delta; it is
  polymorphic via `targetType` + `targetId`. **`targetType` accepts all five
  target types** — `Project`, `MaintenancePlan`, `MaintenanceOccurrence`, `Issue`,
  `HistoryEntry` — so a `TagPicker` belongs on all five detail screens. The
  mutation response returns an **empty** tag set by design; **read endpoints are
  the source of truth** (re-read the record to repopulate chips, §1.19).

### 1.17 Server-computed overdue (Phases 8+ — backend Phase B)

`isOverdue` / `overdueSince` / `daysOverdue` now appear on **project**,
**project-task**, **issue**, and **maintenance-occurrence** responses. They are
computed server-side at read time against UTC "today" — not persisted, no status
enum.

- **Render the returned fields. Never recompute overdue client-side** from
  `dueDate`/`targetEndDate` — you will disagree with the server near timezone
  midnight.
- Because it's read-time, it goes stale across day boundaries — rely on React
  Query refetch (focus/invalidation) to refresh; don't memo it into a status that
  outlives the data.
- Add one presentation helper + badge (`components/property/overdue-badge.tsx`)
  driven purely by `{ isOverdue, daysOverdue }`, reused on every list/detail.

### 1.18 Snooze semantics (Phase 8 — maintenance occurrences)

Occurrence responses gained `originalDueDate`, `effectiveReminderDate`,
`snoozedUntil`, `snoozedAt`, `snoozeReason`. New commands: `snoozePropertyMaintenanceOccurrence`
(POST; body `SnoozeOccurrenceRequest` = `{ householdId, snoozedUntil, reason }` —
needs a future `snoozedUntil`) and `clearPropertyMaintenanceOccurrenceSnooze`
(**DELETE**).

- **Snooze does not move `dueDate`.** For "when does this nag next" always use
  `effectiveReminderDate` (= `snoozedUntil ?? dueDate`). Sort/group the upcoming
  list by `effectiveReminderDate`, but keep `dueDate` visible as the real due
  date.
- **Validate `snoozedUntil` is in the future before submit** (`> today`,
  DateOnly per §1.6) — the backend rejects past dates; map 422 to a field error
  anyway.
- ✅ **Snooze vs. overdue — RESOLVED 2026-06-15, and the behavior FLIPPED from the
  earlier draft.** Overdue is now measured against the planned `dueDate` only, so a
  **snoozed-but-past-due occurrence reports `isOverdue: true`** — snoozing shifts
  `effectiveReminderDate` but does **not** clear the overdue state. The
  `?isOverdue=true/false` maintenance filter matches this. → A snoozed row can show
  **both** the overdue badge (§1.17) **and** the snoozed/next-reminder info. Do not
  suppress the overdue badge for snoozed rows. (Per §1.17, render the returned
  `isOverdue`; never recompute.)
- ⚠️ **Naming gotcha:** the request field is `reason`, but the occurrence response
  field is `snoozeReason` — they are not the same identifier.

### 1.19 Tag read-back (Phases 9+ — RESOLVED 2026-06-15)

Earlier guidance said read endpoints didn't return assigned tags — **fixed.**
Read/detail responses now carry `tags?: PropertyTagResponse[]`:
`ProjectResponse`, `ProjectListItemResponse`, `IssueResponse`,
`MaintenancePlanResponse`, `HistoryEntryResponse`, `UpcomingOccurrenceItem`, and
timeline items. → **Render tag chips from `record.tags` on those surfaces.**

- `tags` is **optional** (`tags?:`) and mutation responses return an **empty**
  set by design — treat reads as source of truth, code `record.tags ?? []`, and
  after an `AssignTags` mutation invalidate/refetch the record to repopulate chips
  rather than reading the mutation echo.
- You can still also _filter_ a list by `tagIds` (AND-matched).
- ⚠️ **One residual gap:** `IssueListItemResponse` (the issue **list** item) has
  **no** `tags[]` — every other read surface including `ProjectListItemResponse`
  does. So tag chips work on the issue **detail** screen but not on issue **list
  cards**. If a design needs chips on issue list rows, request that field from the
  backend (§ Phase 10) — don't fetch each issue's detail to fake it.

### 1.15 Do NOT build (out of scope)

- Server actions for mutations (keep client-side).
- Any direct `fetch` to the .NET backend (always the generated client +
  `serverClient` for prefetch).
- A currency picker (SEK only).
- Pagination controls (backend has none yet for projects/history — render full
  lists; add a note if lists grow).
- Calendar/Gantt visualizations beyond a simple chronological occurrence list
  (can come later; horizon is configurable but default 30 days).

---

## 2. Endpoint → hook reference (for the implementing agent)

All identifiers below are **exact** generated exports from
`api/generated/@tanstack/react-query.gen.ts` and `api/generated/zod.gen.ts`.

### Projects

| Operation                               | Read/Write | Hook export                                                            | Zod body                                     |
| --------------------------------------- | ---------- | ---------------------------------------------------------------------- | -------------------------------------------- |
| List projects (`status`,`area` filters) | R          | `listPropertyProjectsOptions` / `listPropertyProjectsQueryKey`         | `zListPropertyProjectsQuery`                 |
| Get project (full, nested)              | R          | `getPropertyProjectOptions` / `getPropertyProjectQueryKey`             | —                                            |
| Get budget snapshot                     | R          | `getPropertyProjectBudgetOptions` / `getPropertyProjectBudgetQueryKey` | —                                            |
| Get tasks                               | R          | `getPropertyProjectTasksOptions` / `getPropertyProjectTasksQueryKey`   | —                                            |
| Create project                          | W          | `createPropertyProjectMutation`                                        | `zProjectRequest`                            |
| Update project                          | W          | `updatePropertyProjectMutation`                                        | `zProjectRequest`                            |
| Delete project                          | W          | `deletePropertyProjectMutation`                                        | —                                            |
| Change status                           | W          | `changePropertyProjectStatusMutation`                                  | `zChangeProjectStatusRequest`                |
| Add task                                | W          | `addPropertyProjectTaskMutation`                                       | `zProjectTaskRequest`                        |
| Update task                             | W          | `updatePropertyProjectTaskMutation`                                    | `zProjectTaskRequest`                        |
| Delete task                             | W          | `deletePropertyProjectTaskMutation`                                    | —                                            |
| Reorder tasks (full id set!)            | W          | `reorderPropertyProjectTasksMutation`                                  | `zReorderTasksRequest`                       |
| Add link                                | W          | `addPropertyProjectLinkMutation`                                       | `zProjectLinkRequest`                        |
| Remove link                             | W          | `removePropertyProjectLinkMutation`                                    | —                                            |
| Add attachment (multipart `file`)       | W          | `addPropertyProjectAttachmentMutation`                                 | `zAddPropertyProjectAttachmentBody` (`file`) |
| Attachment content                      | R          | `getPropertyProjectAttachmentContentOptions` (or direct proxy `<img>`) | —                                            |
| Remove attachment                       | W          | `removePropertyProjectAttachmentMutation`                              | —                                            |

### Maintenance

| Operation                                             | R/W | Hook export                                                         | Zod body                                           |
| ----------------------------------------------------- | --- | ------------------------------------------------------------------- | -------------------------------------------------- |
| List plans (`activeOnly`)                             | R   | `listPropertyMaintenancePlansOptions` / `...QueryKey`               | `zListPropertyMaintenancePlansQuery`               |
| Get plan (+ `nextOccurrence`)                         | R   | `getPropertyMaintenancePlanOptions` / `...QueryKey`                 | —                                                  |
| Create plan (→ materializes first occurrence)         | W   | `createPropertyMaintenancePlanMutation`                             | `zMaintenancePlanRequest`                          |
| Update plan                                           | W   | `updatePropertyMaintenancePlanMutation`                             | `zMaintenancePlanRequest`                          |
| Delete plan                                           | W   | `deletePropertyMaintenancePlanMutation`                             | —                                                  |
| Deactivate plan                                       | W   | `deactivatePropertyMaintenancePlanMutation`                         | —                                                  |
| List upcoming occurrences (`horizonDays`, default 30) | R   | `listPropertyUpcomingMaintenanceOccurrencesOptions` / `...QueryKey` | `zListPropertyUpcomingMaintenanceOccurrencesQuery` |
| Complete occurrence (→ suggestedHistory + next)       | W   | `completePropertyMaintenanceOccurrenceMutation`                     | `zCompleteOccurrenceRequest`                       |
| Skip occurrence (→ next)                              | W   | `skipPropertyMaintenanceOccurrenceMutation`                         | `zSkipOccurrenceRequest`                           |
| Promote occurrence → project (201)                    | W   | `promotePropertyMaintenanceOccurrenceMutation`                      | `zPromoteOccurrenceRequest`                        |

### Logbook / History

| Operation                            | R/W | Hook export                                                       | Zod body                    |
| ------------------------------------ | --- | ----------------------------------------------------------------- | --------------------------- |
| List history (`year`,`area`,`type`)  | R   | `listPropertyHistoryOptions` / `listPropertyHistoryQueryKey`      | `zListPropertyHistoryQuery` |
| Create entry (photos on create only) | W   | `createPropertyHistoryEntryMutation`                              | `zHistoryEntryRequest`      |
| Update entry (no `photoRefs`)        | W   | `updatePropertyHistoryEntryMutation`                              | `zHistoryEntryRequest`      |
| Delete entry                         | W   | `deletePropertyHistoryEntryMutation`                              | —                           |
| Photo content                        | R   | `getPropertyHistoryPhotoContentOptions` (or direct proxy `<img>`) | —                           |

**History type ↔ source-id rules (enforce in the form):**

- `Manual` → must send **no** source ids.
- `Project` → may set `sourceProjectId`, must **not** set `sourceMaintenanceOccurrenceId`.
- `Maintenance` → may set `sourceMaintenanceOccurrenceId`, must **not** set `sourceProjectId`.

---

## 3. Phases

Each phase is independently shippable and verifiable. Build in order.

### Phase 0 — Spec-sync fallout: MoneyDto migration ✅ DONE

**Goal:** restore a green `pnpm typecheck` after the spec sync.

The Property spec re-emit consolidated `MoneyRequest` + `MoneyResponse` into a
single shared `MoneyDto` (`{ amount: string; currency: Currency }`) — the old
names no longer exist. The backend confirmed this is intentional (`MoneyDto` is
now the one shared wire DTO for Economy and Property; `amount` is a decimal
string). The transient `number | string` widening was a spec-transformer
regression and is now fixed (`amount: string`).

**Applied** in this branch: renamed the type references `MoneyResponse` /
`MoneyRequest` → `MoneyDto` in `lib/economy/money.ts`,
`components/economy/money.tsx`, `lib/economy/analytics.ts`. No coercion needed
(amount is `string` again). `pnpm typecheck` is **clean**; economy money +
analytics tests pass (19). Could ship as a standalone chore
("chore(api): migrate to MoneyDto after spec sync") or fold into the Property
branch.

### Phase 1 — Shell, scaffolding & shared utilities

**Goal:** the Property section exists, is navigable, scoped, and has the shared
building blocks every later phase needs.

**Workstreams**

- **WS1.1 Routing/shell**: `app/(app)/app/h/[slug]/property/layout.tsx`
  (server prefetch of `listPropertyProjectsOptions` for first paint),
  `page.tsx` (redirect to `./projects`), and `components/property/property-shell.tsx`
  (mirrors `economy-shell.tsx`).
- **WS1.2 Shared libs**: `lib/property/enums.ts` (§1.4), `lib/property/dates.ts`
  (§1.6), `lib/property/attachment.ts` (§1.10), `lib/property/use-can-write-property.ts`
  (§1.3), money decision per §1.5. Add `PROPERTY_PERMISSION` to
  `lib/household-permission-strings.ts`.
- **WS1.3 i18n**: `messages/en/property.json` + register in `index.ts`; add
  sidebar label key.
- **WS1.4 Sidebar**: extend `components/app-shell/household-nav.tsx` (§1.13).
- **WS1.5 Skeletons**: `components/property/property-skeletons.tsx`.

**Acceptance**

- `/app/h/<slug>/property` renders inside the household shell and redirects to
  `/projects`; sidebar shows a collapsible Property group with three sub-items.
- `pnpm build` passes (new routes). `pnpm typecheck`/`lint` clean.
- No data yet beyond an empty projects list placeholder.

---

### Phase 2 — Projects: list + detail (read) + create/edit/delete

**Goal:** full project CRUD minus the nested collections.

**Surfaces**

- `property/projects/page.tsx` — list (prefetched). Filters: `status` (enum
  select) + `area` (text), via `nuqs` URL state (mirror Economy filter parsers).
  Each row: name, status badge, area, target dates, `budgetEstimate` via `<Money>`.
  Empty state + "New project" (write-gated).
- `property/projects/new/page.tsx` — create form (`zProjectRequest`).
- `property/projects/[projectId]/page.tsx` — detail (prefetch
  `getPropertyProjectOptions`). Header (name/status/area/dates/budget), notes,
  and **placeholders** for tasks/links/attachments (filled in Phase 3). Edit +
  Delete (write-gated; delete confirms via dialog).

**Details**

- Status badge component keyed off `ProjectStatus` with color variants.
- Date inputs per §1.6; money via `<MoneyInput>`.
- Invalidation per §1.8.

**Acceptance**

- Create → appears in list; edit persists; delete removes (with confirm).
- 422/409 surface as toasts; 400 maps to field errors.
- Filters reflect in URL and refetch.

---

### Phase 3 — Project tasks, links & attachments

**Goal:** the nested collections on the project detail page.

**Surfaces (all on `projects/[projectId]`)**

- **Tasks**: list ordered by `sortOrder`; add/edit/delete; status select
  (`ProjectTaskStatus`); optional `estimate` (`<MoneyInput>`), `assigneeId`,
  `dueDate`. **`assigneeId` is a household-member user id** — populate the picker
  from `GET /v1/households/{householdRef}/members` (use the generated members
  query hook; pass the slug as `householdRef`). Use `member.userId` as the value;
  skip/disable rows where `userId` is null or the member is anonymized.
  **Reorder** via Up/Down buttons → `reorderPropertyProjectTasksMutation` with the
  **complete** id array in new order.
- **Links**: list (label + url, opens in new tab `rel="noopener"`); add/remove.
  Validate URL (zod already does; show field error on 422).
- **Attachments**: upload (`<input type="file">`, validate via
  `lib/property/attachment.ts` before mutate; `query: { householdId }`,
  `body: { file }`); list (fileName, contentType, size); view/download via direct
  proxy URL (§1.10); remove (write-gated, confirm).

**Acceptance**

- Reorder sends all ids; sending a subset is impossible from the UI.
- Disallowed file type/size blocked client-side with a toast (no network call).
- Uploaded image renders from the proxy content URL; PDF opens/downloads.

---

### Phase 4 — Project status lifecycle & budget

**Goal:** status transitions + Economy-linked budget snapshot + suggested history.

**Surfaces**

- Status control on project detail: transitions across
  `Planning → Active → OnHold → Done` via `changePropertyProjectStatusMutation`.
- On → `Done`: handle `ChangeProjectStatusResponse.suggestedHistoryEntry` per
  §1.9 (open pre-filled logbook-create — depends on Phase 6 form; if Phase 6 not
  yet built, store the draft and show the prompt as a no-op TODO, OR sequence
  Phase 6 before this — **recommended: build Phase 6 before wiring the suggestion
  prompt**, or land the prompt in Phase 6).
- Budget panel: `getPropertyProjectBudgetOptions` → show `estimate`,
  `linkedTotal`, `remaining` (all `<Money>`), and `transactionCount`. All values
  come from the backend — no client math. The Property budget endpoint is
  **read-only aggregation**.

**Linking spend (Economy-side, confirmed).** Projects are linked to spend by
tagging **Economy transactions** with a project id — not through any Property
endpoint:
`POST /v1/economy/transactions/{transactionId}/project`, body
`{ householdId, projectId }` (set `projectId` to a UUID to link, `null` to
unlink). Any "link this transaction to a project" affordance therefore belongs in
the **Economy transaction UI**, not here. For Property v1 the budget panel is
display-only; a project→transactions linking surface is optional and, if built,
lives on the Economy side (flag as a follow-up; out of scope for these phases).

**Acceptance**

- Status change persists and re-renders badge; budget panel reflects values.
- Completing a project surfaces the suggested-history prompt (wired with Phase 6).

---

### Phase 5 — Maintenance: plans + occurrences

**Goal:** recurring maintenance plans and their occurrence roadmap.

**Surfaces**

- `property/maintenance/page.tsx` — two regions:
  - **Plans** list (`listPropertyMaintenancePlansOptions`, `activeOnly` toggle):
    title, area, recurrence (`recurrenceInterval` + `recurrenceUnit` →
    "every 6 Month(s)"), `anchorDate`, `leadTimeDays`, `isActive` badge.
    Create/edit (`zMaintenancePlanRequest`), delete, **deactivate** (write-gated).
  - **Upcoming occurrences** (`listPropertyUpcomingMaintenanceOccurrencesOptions`,
    `horizonDays` control, default 30): chronological list grouped by due date;
    each shows planTitle, area, dueDate, status badge (`MaintenanceOccurrenceStatus`).
- Occurrence actions (write-gated):
  - **Complete** (`completePropertyMaintenanceOccurrenceMutation`, optional
    `notes` ≤2000) → handle `suggestedHistoryEntry` (§1.9) + show `nextOccurrence`.
  - **Skip** (`skipPropertyMaintenanceOccurrenceMutation`, optional notes) →
    show `nextOccurrence`.
  - **Promote** (`promotePropertyMaintenanceOccurrenceMutation`,
    `zPromoteOccurrenceRequest`) → creates a project (201), marks occurrence
    `Done`; on success navigate to the new project detail. Invalidate projects +
    occurrences lists.
- Plan detail (optional sub-route) showing `nextOccurrence`.

**Notes**

- Creating a plan materializes the first occurrence — invalidate the occurrences
  list after create.
- Complete/skip schedule the next occurrence unless the plan was deactivated.

**Acceptance**

- Create plan → first occurrence appears in upcoming list.
- Complete/skip advances to the next occurrence; promote lands on a new project.
- Suggested history from completion flows into the logbook prompt.

---

### Phase 6 — Logbook (History)

**Goal:** the household's record of completed work, plus the suggested-entry
intake used by Phases 4 & 5.

**Surfaces**

- `property/logbook/page.tsx` — list (`listPropertyHistoryOptions`) with filters
  `year` (number/select), `area` (text), `type` (`HistoryEntryType` select), via
  `nuqs`. Each entry: date, title, area, cost (`<Money>`), type badge, photo
  thumbnails (proxy content URLs, §1.10), and source link (to project /
  occurrence when `sourceProjectId` / `sourceMaintenanceOccurrenceId` present).
- Create form (`zHistoryEntryRequest`) — **reusable**, accepts an optional
  `initialValues` (the suggested-entry draft from §1.9). Enforces the
  type↔source-id rules (§2). Photos: on **create** only, via
  `photoRefs: HistoryPhotoRefRequest[]` (from a suggestion's `photoRefs`, or — if
  a standalone photo-attach flow is needed — see Open Items; for v1, photos only
  flow in from suggestions).
- Edit form — same fields **minus** `photoRefs` (update doesn't accept them);
  keep existing photos read-only.
- Delete (write-gated, confirm).

**Wire-up**

- Export the create form so Phase 4/5 suggestion prompts open it pre-filled.
- `Manual` entries: hide/clear source-id fields.

**Acceptance**

- Create/edit/delete work; filters reflect in URL.
- A suggested entry from completing a project or occurrence opens this form
  pre-filled and, on confirm, persists with photos copied.
- Type/source-id invariants are enforced before submit.

---

---

## 3b. Phases 7–12 — backend Property Phases 5–9 follow-up

> Added after the backender's "Phases 5–9" summary (2026-06-15), then **revised
> after the spec was re-synced and the backender shipped fixes for the review
> feedback the same day.** Phases 1–6 above shipped against the **pre-Phase-5**
> contract; the backend has since changed contracts those screens consume
> (Section A) and added new surfaces.
>
> **Sync status: DONE.** `pnpm api:sync` + `pnpm api:generate` have run — the new
> contract is in `api/generated/`. Identifiers below marked "confirmed post-sync"
> were verified against the generated files; the only thing still red is the 19
> area→areaId typecheck errors, which Phase 7's migration resolves.
>
> **Backender fixes verified 2026-06-15 (re-sync confirmed):** new enums are real
> unions (`ProjectPriority`, `PropertyIssueStatus`, `PropertyIssueSeverity`, …);
> property integer fields un-widened to `int32`; `areaName` populated server-side
> (no client cache); `tags[]` on read responses; unarchive + areas-reorder +
> timeline `offset`/`limit` endpoints added; snooze-vs-overdue behavior settled
> (snoozed-but-overdue stays overdue). See §4b for the full status list.

### Mapping: backend phase → frontend phase

| Backend (summary)                                                 | Frontend phase                           | Nature                       |
| ----------------------------------------------------------------- | ---------------------------------------- | ---------------------------- |
| A. `area` string → `areaId` (breaks projects/maintenance/logbook) | **Phase 7**                              | Breaking migration           |
| Phase 5: Areas & Tags CRUD                                        | **Phase 7** (Areas) + **Phase 9** (Tags) | Net-new + migration enabler  |
| B. `priority`, overdue triple, snooze fields, new list filters    | **Phase 8**                              | Additive on existing screens |
| Phase 6: Issue tracker                                            | **Phase 10**                             | Net-new                      |
| Phase 8: Activity feed + Timeline                                 | **Phase 11**                             | Net-new read surfaces        |
| Phase 9: Notifications deep-linking                               | **Phase 12**                             | Route verification           |

---

### Phase 7 — Spec re-sync + Areas foundation + `area` → `areaId` migration ⚠️ BLOCKING

**Goal:** re-sync the spec, replace every free-text `area` input/display with an
`areaId`-based picker + client-side name resolution, ship Areas CRUD, and restore
a green `pnpm typecheck` / `pnpm build`.

This is the single biggest item (backender Section A). It touches **live shipped
code** and the tree will not typecheck between the sync and the end of this phase.
Do it as one focused branch; do not interleave with the additive phases.

**Workstreams**

> **Updated 2026-06-15 after the sync + backender follow-up.** The spec is now
> synced (this is done). The area-resolution **cache is obsolete** — backend
> populates `areaName` on every response (§1.16), so WS7.2/WS7.3/WS7.5 below no
> longer build `useAreaMap`/`useAreaName`; the `AreaPicker` still needs the
> ListAreas catalog (for the _option list_), but **display** reads `record.areaName`
> directly. Areas also gained **reorder** + dedicated **unarchive** (§1.16). The 19
> typecheck errors after sync are exactly the area→areaId migration below.

- **WS7.1 Re-sync & assess.** ✅ Done — `pnpm api:sync` + `pnpm api:generate` ran;
  generated types now carry `areaId` + `areaName`, and `priority` is the typed
  `ProjectPriority` union. `pnpm typecheck` reports **19 errors**, all the
  area→areaId fallout below: `components/property/projects/project-form.tsx`
  (`area` field),
  `project-detail.tsx:333` (`project.area` display),
  `components/property/maintenance-page.tsx` (plan form area, occurrence/promote
  area, `plan.area`/`occurrence.area` display), and
  `components/property/logbook/history-entry-form.tsx` + `logbook-page.tsx`
  (`entry.area` display + `area` filter input). The `area` filter on the
  **projects** list (`project-filters.ts`, `projects-list-page.tsx`) also moves
  from a free-text param to an `areaId` select.
- **WS7.2 Areas CRUD.** A management surface
  `app/(app)/app/h/[slug]/property/areas/page.tsx` (or a dialog off the property
  shell — decide; a dedicated page is simpler and deep-linkable for Phase 12):
  list (default non-archived; `includeArchived` toggle), create
  (`createPropertyAreaMutation`, body `zPropertyAreaRequest`), rename
  (`updatePropertyAreaMutation`), archive (`archivePropertyAreaMutation`, POST
  `…/archive`), **unarchive** (`unarchivePropertyAreaMutation`, POST
  `…/unarchive`), and **reorder** (`reorderPropertyAreasMutation`, body
  `{ householdId, areaIds[] }`, Up/Down per § Phase 3). Write-gated on
  `PROPERTY_PERMISSION.Write`. Names unique case-insensitive → surface 409/422 as a
  field error (§1.16). **No area-resolution cache** — `areaName` is populated.
- **WS7.3 AreaPicker.** `components/property/area-picker.tsx` — a shadcn
  `Select`/combobox whose **option list** subscribes to `listPropertyAreasOptions`
  (non-archived areas **plus** the current value if since-archived), with a
  nullable/"No area" option and an inline "＋ New area" affordance. Reused by
  project / maintenance-plan / occurrence-promote / history forms. (This is the one
  place that still queries the catalog — for options, not for name display.)
- **WS7.4 Migrate writes.** In `zProjectRequest` / `zMaintenancePlanRequest` /
  `zHistoryEntryRequest` / `zPromoteOccurrenceRequest`-driven forms, replace the
  free-text `area` field with `areaId` (send `null` when cleared). Update TanStack
  Form default values (`area: x.area ?? ""` → `areaId: x.areaId ?? null`). Note
  `PromoteOccurrenceRequest`/`PromoteIssueToProjectRequest` now also require
  `priority` (typed `ProjectPriority`) — default `"Medium"`.
- **WS7.5 Migrate reads.** Everywhere an area renders (projects list/detail,
  maintenance plans/occurrences, logbook list, upcoming-occurrence list), render
  **`record.areaName ?? "—"`** directly — the removed `record.area` is gone and
  `areaName` is now populated server-side (§1.16). No client resolution.
- **WS7.6 List filters.** Projects/maintenance/logbook `area` text filters become
  `areaId` selects sourced from the `AreaPicker`/ListAreas catalog. Update the
  `nuqs` parsers in `lib/property/*-filters.ts` (param renamed `area` → `areaId`,
  value is a GUID or cleared).
- **WS7.7 i18n.** Add `property.areas.*` (management UI, picker, empty states) to
  `messages/en/property.json`. Add an `areas` sidebar sub-item (§1.13) if a
  dedicated page is chosen.

**Acceptance**

- `pnpm api:sync && pnpm api:generate` ran; generated types now carry `areaId`
  (and the removed `area` string is gone). `pnpm typecheck` / `pnpm lint` /
  `pnpm build` green again.
- Every area input is now a picker; every area display reads `record.areaName`
  directly; archived areas are hidden from pickers but a record already on an
  archived area still shows it.
- Areas CRUD works (create/rename/archive/unarchive/reorder; duplicate name →
  field error).
- `permission-review` skill run (write affordances gated).

---

### Phase 8 — Additive response fields: priority, overdue, snooze

**Goal:** surface the new additive fields (backender Section B) on screens that
already exist. No new routes.

**Surfaces**

- **Project priority.** `Low/Medium/High/Critical`, default `Medium`. Add to
  `lib/property/enums.ts` (ordered array + label-key map, derived from the new
  `zProjectPriority.options`) and to `messages/en/property.json`
  (`property.enums.projectPriority.*`). Add a priority `<Select>` to the project
  create/edit form, a priority badge on list rows + detail header, and a
  `priority?` filter on the projects list (`nuqs` + `project-filters.ts`).
- **Overdue triple.** Per §1.17: `components/property/overdue-badge.tsx` driven by
  `{ isOverdue, daysOverdue }`. Render on project list/detail, project tasks,
  maintenance occurrences, and (Phase 10) issues. Re-fetch on focus so it refreshes
  across day boundaries; never recompute client-side.
- **Snooze.** Per §1.18, on the upcoming-occurrences surface in
  `maintenance-page.tsx`:
  - Show `effectiveReminderDate` as "next reminder", keep `dueDate` visible as the
    real due date; sort/group by `effectiveReminderDate`.
  - **Snooze** action (write-gated) → dialog with a future-dated `snoozedUntil`
    (DateOnly, validate `> today`) + optional **`reason`** (request field name;
    the response echoes it as `snoozeReason` — §1.18); calls
    `snoozePropertyMaintenanceOccurrenceMutation`; show `snoozedUntil`/`snoozeReason`
    on snoozed rows with a "Clear snooze" action
    (`clearPropertyMaintenanceOccurrenceSnoozeMutation`, **DELETE**). Invalidate
    the upcoming-occurrences list.
  - A snoozed-but-past-due occurrence **still shows the overdue badge**
    (`isOverdue: true` — behavior resolved 2026-06-15, §1.18). Render snooze info
    and overdue together; do not suppress.

**Generated identifiers (confirmed post-sync 2026-06-15):** `ProjectPriority`
union + `zProjectPriority` enum; `snoozePropertyMaintenanceOccurrenceMutation` +
`zSnoozeOccurrenceRequest`; `clearPropertyMaintenanceOccurrenceSnoozeMutation`.
Priority is the **generated enum** — `lib/property/enums.ts` adds only the ordered
array (`zProjectPriority.options`) + i18n label map, same as the other enums (§1.4).

**Acceptance**

- Project priority shows on form/list/detail and filters; default `Medium` when
  unset.
- Overdue badge appears wherever the triple is returned (incl. snoozed-but-overdue
  rows); nothing recomputes it client-side (grep the diff for date math on
  `dueDate`/`targetEndDate`); no `Number()` coercion on `daysOverdue` (it's `int32`).
- Snooze sets a future reminder without moving `dueDate`; past dates rejected
  before submit; clear-snooze restores; lists refetch.

---

### Phase 9 — Tags: CRUD + filters

**Goal:** household-scoped Tags management, tag assignment, and tag filtering —
within the read-back constraint (§1.19).

**Surfaces**

- **Tags CRUD** (mirror Areas, §1.16): management page/dialog —
  list (non-archived default, `includeArchived` toggle), create, rename, archive,
  unarchive. Names unique case-insensitive → field error on conflict. Write-gated.
- **TagPicker** (`components/property/tag-picker.tsx`): multi-select of
  non-archived tags (+ keep already-selected archived ones), backing `AssignTags`
  (`PUT /v1/property/tags/assignments`). Because assign is a **full replace**
  (§1.16), submit the complete `tagIds[]`. The request is polymorphic
  (`targetType` + `targetId`); **`targetType` accepts all five target types**, so
  mount the picker on **all five detail screens**: project, issue, maintenance
  plan, maintenance occurrence, history entry. The assign **response returns an
  empty tag set by design** → after a successful assign, invalidate/refetch the
  record (its GET now includes `tags`, §1.19) rather than reading the mutation echo.
- **Tag chips render from `record.tags`** (resolved 2026-06-15 — §1.19): show them
  on every read surface that now carries `tags?` (projects incl. list, issue
  detail, maintenance, history, occurrences, timeline). Code `record.tags ?? []`.
  Residual: the issue **list** item has no `tags[]` — no chips on issue list rows
  until backend adds it.
- **Tag filters** on projects / maintenance / logbook lists: `tagIds[]`
  (**AND-matched** — all selected tags must be present). `nuqs` array param in the
  `*-filters.ts` helpers.

**Generated identifiers (confirmed post-sync 2026-06-15):** `listPropertyTags*`,
`createPropertyTagMutation` (body `zPropertyTagRequest`), `updatePropertyTagMutation`,
`archivePropertyTagMutation`, `unarchivePropertyTagMutation`,
`assignPropertyTagsMutation` + `zAssignTagsRequest`; projects/maintenance/history
list query params gained `tagIds`. (Tags are **not** reorderable — no tag reorder
endpoint.)

**Acceptance**

- Tags CRUD works (create/rename/archive/unarchive); duplicate name → field error.
- Tag filters AND-match and reflect in the URL.
- AssignTags sends the full desired set; chips repopulate from the record's GET
  after refetch (not from the empty mutation echo).

---

### Phase 10 — Issue tracker (backend Phase 6)

**Goal:** net-new issue tracking surface under the property shell.

**Surfaces**

- Route group `app/(app)/app/h/[slug]/property/issues/`: list (prefetched),
  `[issueId]` detail, `new`. Sidebar sub-item (§1.13).
- **Status** `Open/InProgress/Resolved/Closed`, **severity** `Low→Critical` — both
  are now generated enums (`PropertyIssueStatus`, `PropertyIssueSeverity` +
  `z*`), so `lib/property/enums.ts` adds only ordered arrays + label maps (§1.4).
  Status & severity badges; overdue badge (§1.17). Filters: status, severity,
  `areaId`, `tagIds`.
- **CRUD.** Create is `reportPropertyIssue` (body `zIssueRequest` =
  `{ householdId, title, description, areaId, severity, dueDate, notes }` — note
  **no `status` field**: status is set only via `changePropertyIssueStatusMutation`).
  Update is `updatePropertyIssueMutation`; delete `deletePropertyIssueMutation`.
  `areaId` via `AreaPicker` (§1.16); tags via `TagPicker` on detail (§ Phase 9).
- **Issue ↔ maintenance links (NOT in the original summary — new scope).**
  `IssueResponse` carries `linkedProjectId`, `linkedMaintenancePlanId`,
  `linkedMaintenanceOccurrenceId`. Endpoints: `linkPropertyIssueToMaintenancePlanMutation`,
  `linkPropertyIssueToMaintenanceOccurrenceMutation`, and `unlinkPropertyIssueMutation`.
  On the issue detail, show linked records and a link/unlink affordance
  (write-gated). Invalidate the issue on link/unlink.
- **Auto-close behavior:** completing a project auto-closes its linked issues
  server-side. After a project goes `Done` (Phase 4 status flow), **invalidate the
  issues list** so the auto-closed issues refresh. Wire this into the existing
  `changePropertyProjectStatusMutation` success handler.
- **PromoteIssueToProject** returns `{ issue, project }` in one response — seed
  both caches from the response and navigate to the new project; **no refetch**
  (mirrors `promoteOccurrence → { occurrence, project, nextOccurrence }`). The
  promote request (`PromoteIssueToProjectRequest`) requires `priority` (typed
  `ProjectPriority`) — default `"Medium"`.
- **No suggested logbook entry on resolve** — resolving an issue does _not_ emit a
  `suggestedHistoryEntry` (unlike project/maintenance completion). Do not wire the
  §1.9 prompt to issue resolution.

**Generated identifiers (confirmed post-sync 2026-06-15):** `listPropertyIssuesOptions`,
`getPropertyIssueOptions`, `reportPropertyIssueMutation` (⚠️ not `create…`),
`updatePropertyIssueMutation`, `changePropertyIssueStatusMutation`,
`promotePropertyIssueToProjectMutation`, `deletePropertyIssueMutation`,
`link/unlinkPropertyIssue…Mutation`; `zIssueRequest`, `zPromoteIssueToProjectRequest`,
`PropertyIssueStatus`, `PropertyIssueSeverity`.

**Acceptance**

- Issue CRUD + status transitions work; badges and filters render; link/unlink to
  maintenance plan/occurrence works.
- Completing a project refetches issues and shows the linked ones auto-closed.
- Promote lands on the new project from the single response (no extra GET).

---

### Phase 11 — Activity feed + Timeline (backend Phase 8)

**Goal:** two net-new read surfaces, both distinct from the existing Logbook.

**Surfaces**

- **Activity feed** — recent operational events. `PropertyActivityItemResponse`:
  `verb`, `actorId` (nullable = system action → render "System"),
  `targetType`/`targetId`, `summary`, `metadata` (string→string map), `occurredAt`;
  query params `since?` / `targetType?` / `targetId?` / `limit?`. Surface as a
  property-overview/dashboard feed (e.g. `property/page.tsx` could host it instead
  of a bare redirect, or a dedicated `property/activity/`). `GetPropertyActivitySummary`
  gives counts by verb/target (`byVerb`/`byTargetType` arrays of `{ key, count }`)
  — render as dashboard stat tiles. This is **product activity, separate from
  Audit** — do not route it through the audit UI.
  - **`verb` is an open `string`** (backend keeps it extensible by design, decided
    2026-06-15) → render via an i18n label map with a **humanized fallback** for
    unknown verbs. `targetType` IS a union (safe to switch on exhaustively).
- **Timeline** — the long-term "property memory" (`ListTimeline`). v1 sources
  **only** from history entries (same data as the Logbook `ListHistory` screen) —
  so **keep the Logbook page as-is** (Phase 6) and add Timeline as a separate
  memory view if/when desired. Timeline carries inline `tags[]` (`TimelineTagResponse`)
  → render tag chips here. Render `areaName` directly (§1.16).
  - ✅ **Paging available (resolved 2026-06-15):** `ListTimeline` now takes
    `offset` + `limit` (limit clamped to 100) with `hasMore` / `totalCount` — build
    real pagination (load-more or pages), not a hard 100-cap notice. The `year`
    filter still narrows.

**Generated identifiers (confirmed post-sync 2026-06-15):** `listPropertyActivityOptions`,
`getPropertyActivitySummaryOptions`, `listPropertyTimelineOptions`; the timeline
query (`zListPropertyTimelineData`/query) includes `year? / offset? / limit?`.

**Acceptance**

- Activity feed renders verbs/summaries with system vs. actor attribution
  (unknown verbs humanized via fallback); summary tiles show counts; it is visibly
  separate from Audit.
- Timeline renders history-sourced memory with inline tag chips and `areaName`;
  paging beyond 100 works via `offset`/`limit`.

---

### Phase 12 — Notifications deep-linking (backend Phase 9)

**Goal:** ensure property notifications deep-link cleanly. Property emits into the
**existing Notifications module** (read/managed through the Notifications API
already integrated) — **nothing new to build on the read side.** The only
obligation: the client routes a notification can target must exist and be
deep-linkable.

**Work**

- Audit the notification link → route mapping for every property target type:
  **project** (`…/property/projects/[projectId]`), **project task** (deep-link to
  the project detail, anchored/scrolled to the task), **maintenance occurrence**
  (`…/property/maintenance` focused on the occurrence — confirm whether an
  occurrence-level route/anchor exists or needs adding), **issue**
  (`…/property/issues/[issueId]`, from Phase 10), **timeline entry**
  (`…/property/…` — decide Logbook entry vs. Timeline view, from Phase 11).
- Each target must work on **hard navigation** (refresh/standalone), not only
  in-app `<Link>` — verify the route resolves server-side with the household
  `[slug]`.
- Confirm the Notifications module's link builder knows the property URL shapes;
  if it builds links from a central map, add the property entries there.

**Acceptance**

- Every property notification target resolves to a real, refresh-safe route.
- No new property-side notification read/write code (confirmed against the
  Notifications integration).
- `pnpm build` green (route additions).

---

## 4. Open items — RESOLVED (backender reply, 2026-06-11)

All blocking unknowns were landed with the backender. Recorded here so the
implementing agent has the answers inline; none remain open for v1.

0. **MoneyDto consolidation — RESOLVED & DONE.** Intentional: `MoneyDto`
   (`{ amount: string; currency: "SEK" }`) is the single shared wire DTO for
   Economy + Property; `amount` is a decimal string. The `number | string`
   widening was a transformer regression, now fixed. Phase 0 migration applied;
   tree is green. ✅

1. **Permissions — RESOLVED.** `/v1/households/my` returns `property.data.read`
   and `property.data.write` per household item. v1: owners **and** members get
   both (no owner-only behavior). Naming mirrors Economy
   (`economy.data.read/write`). → Gate on the real strings (§1.3).

2. **Project ↔ Economy budget linking — RESOLVED.** Property budget is read-only
   aggregation. The link is created on the **Economy** side:
   `POST /v1/economy/transactions/{transactionId}/project`, body
   `{ householdId, projectId }` (UUID to link, `null` to unlink). No Property
   linking endpoint. Budget panel is display-only; any linking affordance is an
   Economy-side follow-up (§ Phase 4).

3. **Task `assigneeId` — RESOLVED.** It's a household-member user id. Populate
   pickers from `GET /v1/households/{householdRef}/members`; use `member.userId`;
   ignore/disable anonymized members or null `userId` (§ Phase 3).

4. **Logbook photos — RESOLVED.** `CreateHistoryEntry` accepts `photoRefs`, but
   the refs must already exist (copy-from-existing-blob-ref, typically from a
   suggested project history entry / project attachment). There is **no**
   standalone "upload manual logbook photo" endpoint, and `update` intentionally
   doesn't accept `photoRefs` (photo changes are create-time only). → v1: photos
   flow only from suggestions; manual entries are text-only (§ Phase 6).

5. **Enums — RESOLVED & DONE.** Now exposed as OpenAPI enum schemas; codegen
   emits literal unions + `z.enum`s. Use the generated types
   (`ProjectStatus`, `ProjectTaskStatus`, `MaintenanceRecurrenceUnit`,
   `MaintenanceOccurrenceStatus`, `HistoryEntryType`) directly (§1.4). List query
   params (`?status=`, `?type=`) are typed too. ✅

6. **Money/locale ownership — assumption (confirm in PR, non-blocking).**
   Property reuses Economy's SEK + `sv-SE` helpers. `MoneyDto.currency` is the
   `Currency` enum (`"SEK"` only), consistent with this. Decide in review whether
   to import from `lib/economy/*` (recommended — avoids drift) or duplicate under
   `lib/property/*` (§1.5).

### 4b. Open items — Phases 7–12 (backend Phases 5–9)

Most of the items raised after the 2026-06-15 sync were resolved by the backender
the same day (re-sync confirms it). Status below.

7. **Snooze vs. overdue — ✅ RESOLVED 2026-06-15 (behavior FLIPPED).** Overdue is
   now measured against planned `dueDate` only: a snoozed-but-past-due occurrence
   reports `isOverdue: true`; snooze does not clear overdue. Render both badges
   (§1.18). No UI suppression.

8. **Tag read-back — ✅ RESOLVED 2026-06-15.** Read/detail responses now carry
   `tags?: PropertyTagResponse[]` on projects, issues, maintenance, history,
   occurrences, timeline. Render chips from `record.tags` (§1.19). Residual: the
   issue **list** item still lacks `tags[]` — request it if chips are needed on
   issue list rows.

9. **Timeline depth — ✅ RESOLVED 2026-06-15.** `ListTimeline` now takes `offset` +
   `limit` (limit clamped to 100) with `hasMore`/`totalCount` for paging beyond the
   first 100; the `year` filter still narrows (§ Phase 11). Build real pagination.

10. **Areas/Tags management home — DECIDE (non-blocking, frontend).** Dedicated
    routes (`property/areas`, `property/tags`) vs. dialogs off the shell.
    Recommended: dedicated pages — simpler and deep-linkable (helps Phase 12). Pick
    once and be consistent (§ Phase 7/9).

11. **`areaName` resolution — ✅ RESOLVED 2026-06-15.** Backend now populates
    `areaName` on every area-bearing response. **Drop the planned `useAreaMap`
    cache**; render `record.areaName` directly with a `?? "—"` fallback (§1.16).
    The original Phase 7 area-cache workstream is obsolete.

12. **Integer widening — ✅ RESOLVED 2026-06-15.** Property `daysOverdue`,
    `sortOrder`, `photoCount`, `count`, `totalCount` are now `int32` (a backend
    smoke test guards against regression); drop any `Number()` coercion. (Remaining
    `number | string` in the spec are pre-existing non-property economy/admin
    types, out of scope.)

13. **Activity `verb` typing — DECIDED: leave as `string`.** Backend keeps `verb`
    an open token set (jobs can extend it; pinning would make adding a verb a
    breaking spec change). Render via an i18n label map with a humanized fallback
    for unknown verbs. (Activity `targetType`, timeline `sourceType`/`type` ARE
    unions.)

14. **Occurrence deep-link target — ✅ RESOLVED (Phase 12, done).** No new
    occurrence-level route. Notifications use a backend-built `href`, and
    `safeNotificationHref` preserves its query string, so the convention is a
    focus query param on the existing list route: `property/maintenance?occurrence=<id>`
    (also `?plan=<id>`, `property/projects/<id>?task=<id>`, `property/logbook?entry=<id>`).
    `lib/property/use-focus-target.ts` scrolls to + flashes the row; landing
    without the param degrades to the plain list. Refresh-safe by construction.
    Timeline-entry target = logbook. Full audit + backend href contract in
    `docs/workflows/phase-12-property-notifications.md`.

---

## 5. Cross-cutting file manifest (what gets created)

```
lib/property/enums.ts                          (§1.4 — ordered arrays + i18n label maps only; types come from generated)
lib/property/dates.ts                          (§1.6)
lib/property/attachment.ts                     (§1.10)
lib/property/use-can-write-property.ts         (§1.3 — wraps useHasHouseholdPermission(.., PROPERTY_PERMISSION.Write))
lib/property/money.ts                          (only if not reusing economy; §1.5)
lib/household-permission-strings.ts            (EDIT: add PROPERTY_PERMISSION)
messages/en/property.json + index.ts           (EDIT register)
components/app-shell/household-nav.tsx          (EDIT: add Property group)

app/(app)/app/h/[slug]/property/layout.tsx
app/(app)/app/h/[slug]/property/page.tsx        (redirect → projects)
app/(app)/app/h/[slug]/property/projects/page.tsx
app/(app)/app/h/[slug]/property/projects/new/page.tsx
app/(app)/app/h/[slug]/property/projects/[projectId]/page.tsx
app/(app)/app/h/[slug]/property/maintenance/page.tsx
app/(app)/app/h/[slug]/property/logbook/page.tsx

components/property/property-shell.tsx
components/property/property-skeletons.tsx
components/property/projects/*  (list, detail, forms, status, budget, tasks, links, attachments)
components/property/maintenance/*  (plans list/form, occurrences list, complete/skip/promote dialogs)
components/property/logbook/*  (list, history-entry-form [reusable], photo grid)
components/property/status-badge.tsx, money.tsx (if duplicating)
```

### Phases 7–12 additions (backend Phases 5–9)

```
# Phase 7 — Areas + area→areaId migration
#   (NO areaId→name cache — areaName is populated server-side, §1.16/open item 11)
components/property/area-picker.tsx            (§1.16 — option list from ListAreas; reused by project/plan/promote/history forms)
components/property/areas/*                    (areas management: list/create/rename/archive/unarchive/reorder)
app/(app)/app/h/[slug]/property/areas/page.tsx (if dedicated page chosen — open item 10)
# EDITs (migration): project-form.tsx, project-detail.tsx, maintenance-page.tsx,
#   logbook/history-entry-form.tsx, logbook/logbook-page.tsx, lib/property/*-filters.ts
#   (area string field/display/filter → areaId)

# Phase 8 — additive fields
components/property/overdue-badge.tsx          (§1.17 — driven by { isOverdue, daysOverdue })
# EDITs: lib/property/enums.ts (+ProjectPriority), project-form/list/detail (priority),
#   maintenance-page.tsx (snooze dialog + effectiveReminderDate; clear-snooze)

# Phase 9 — tags
components/property/tag-picker.tsx             (§1.16 — full-replace AssignTags; on all 5 detail screens)
components/property/tag-chips.tsx              (render record.tags ?? []; §1.19)
components/property/tags/*                     (tags management, mirrors areas; no reorder)
# EDITs: lib/property/*-filters.ts (+tagIds AND-match); project/issue/maintenance/history detail (TagPicker + chips)

# Phase 10 — issues
app/(app)/app/h/[slug]/property/issues/page.tsx
app/(app)/app/h/[slug]/property/issues/new/page.tsx
app/(app)/app/h/[slug]/property/issues/[issueId]/page.tsx
components/property/issues/*                    (list, detail, form, status/severity badges, promote)
# EDITs: lib/property/enums.ts (+PropertyIssueStatus/PropertyIssueSeverity arrays+labels),
#   project status handler (invalidate issues on project Done — auto-close); issue↔maintenance link/unlink

# Phase 11 — activity + timeline
app/(app)/app/h/[slug]/property/activity/page.tsx   (or fold the feed into property/page.tsx)
app/(app)/app/h/[slug]/property/timeline/page.tsx
components/property/activity/*                  (feed + summary tiles)
components/property/timeline/*                  (memory view, inline tag chips, offset/limit paging)

# Phase 12 — notifications deep-linking (mostly verification)
#   Notifications navigate to a backend-built href (NotificationLinkDto.href),
#   not a frontend route map — so no notification-side code. Targets resolve via
#   the existing routes + a focus query param. (open items 10/11/14 resolved)
lib/property/use-focus-target.ts               (?occurrence=/?plan=/?task=/?entry= → scroll + flash a row)
docs/workflows/phase-12-property-notifications.md  (route audit + backend href contract)
# EDITs: lib/property/activity.ts (activityTargetHref emits focus params);
#   maintenance-page.tsx, logbook/logbook-page.tsx, projects/project-nested-collections.tsx
#   (id + highlight ring on plan/occurrence/entry/task rows)
```

---

## 6. Suggested doc split (optional, to match Economy)

If you want the Economy-style per-phase docs, split §3 + §3b into
`docs/workflows/phase-1-property-shell.md` … `phase-12-property-notifications.md`,
each restating the relevant Global rules callouts + Acceptance. This master file is
sufficient to build from as-is. The §3b spec re-sync is **done** and Phase 7–12
endpoint names are confirmed against the generated client (2026-06-15).
