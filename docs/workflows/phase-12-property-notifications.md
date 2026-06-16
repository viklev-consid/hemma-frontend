# Phase 12 Property Notifications (deep-linking)

Property emits into the **existing** Notifications module (read/managed through
the Notifications API). There is **no property-side notification read/write
code** — Phase 12 is purely about making sure every route a property
notification can target resolves cleanly, including on a hard navigation
(refresh / standalone), and that records living inside a list land _focused_ on
the right row.

## How notification links navigate

The backend builds the link and ships it on the notification as
`NotificationLinkDto.href` (an opaque string). The frontend does **not**
construct notification hrefs from a target-type map:

1. `safeNotificationHref(href)` (`components/notifications-utils.ts`) validates
   the href is same-origin and returns `pathname + search + hash` verbatim —
   query string and hash are preserved.
2. The bell dropdown and the SSE toast (`components/bell-dropdown.tsx`,
   `components/notification-toast.tsx`) `router.push()` that path.

So a focus **query param** on an existing list route is the contract: it
survives `safeNotificationHref`, and a notification deep-link behaves
identically to an in-app `<Link>`.

The frontend's own canonical property deep-link map is
`activityTargetHref(slug, targetType, targetId)` in `lib/property/activity.ts`
(used by the activity feed). It emits the same shapes documented below.

## Target → route audit

Every property notification target resolves to a real, refresh-safe route. All
property routes are dynamic (`ƒ` in the build output) and server-render on
demand, so a hard navigation resolves the `[slug]` server-side.

| Target                   | Route                                              | Focus                                   |
| ------------------------ | -------------------------------------------------- | --------------------------------------- |
| Project                  | `…/property/projects/{projectId}`                  | detail page (prefetched)                |
| Project task             | `…/property/projects/{projectId}?task={taskId}`    | scrolls to + flashes the task row       |
| Maintenance plan         | `…/property/maintenance?plan={planId}`             | scrolls to + flashes the plan card      |
| Maintenance occurrence   | `…/property/maintenance?occurrence={occurrenceId}` | scrolls to + flashes the occurrence row |
| Property issue           | `…/property/issues/{issueId}`                      | detail page (prefetched)                |
| Timeline / history entry | `…/property/logbook?entry={historyEntryId}`        | scrolls to + flashes the entry          |

A "timeline entry" notification lands on the **logbook** (where history entries
are created and managed), not the read-only timeline view — confirmed Phase 12.

## Focus mechanism

`lib/property/use-focus-target.ts`:

- `useFocusTarget(param, ready)` reads `?<param>=<id>` (via nuqs), and once the
  list data has loaded (`ready`) scrolls the matching row into view and flashes
  a highlight ring for ~2.5s.
- Each row renders `id={focusElementId(param, rowId)}` and applies
  `FOCUS_RING_CLASS` when `highlightedId === rowId`.

Graceful degradation: if the focus param is absent, or the targeted row is
filtered out / paged past / deleted, nothing happens — the page still resolves
to the plain list. The base route is always valid on its own.

## Contract for the backend notification link-builder

When the Notifications service builds `href` for a property notification, use
these shapes so the deep-link lands focused:

```
/app/h/{slug}/property/projects/{projectId}
/app/h/{slug}/property/projects/{projectId}?task={taskId}
/app/h/{slug}/property/maintenance?plan={planId}
/app/h/{slug}/property/maintenance?occurrence={occurrenceId}
/app/h/{slug}/property/issues/{issueId}
/app/h/{slug}/property/logbook?entry={historyEntryId}
```

A bare list route (`…/property/maintenance`, `…/property/logbook`) without the
focus param is still valid — it just lands on the list without a precise scroll.

## Backend checklist (hard requirements)

The frontend cannot repair a malformed notification href: `MyNotificationResponse`
carries no household id, the path itself is the only scoping signal, and
`safeNotificationHref` passes the path straight to the router. So the backend
must emit a correct, fully-scoped same-origin path.

1. **Always include the `/app/h/{householdRef}` prefix.** Every property route
   lives under the household shell. A path without it does **not** resolve.
   - ❌ `/property/issues/{issueId}` → 404 (observed in the wild).
   - ✅ `/app/h/{householdRef}/property/issues/{issueId}`
2. **`{householdRef}` is the slug** (e.g. `phase-11-home`). If the notification
   builder only has the household GUID, confirm `GET /v1/households/{householdRef}`
   accepts a GUID — the route resolves the ref through that endpoint
   (`lib/economy/resolve-household-id.ts`). If it does not, resolve the slug
   before building the href.
3. **Same-origin only.** Emit a relative path (`/app/h/…`) or a URL on the app
   origin — never the API origin (`https://localhost:7297/…`); `safeNotificationHref`
   drops cross-origin hrefs.
4. **Match the route + focus-param shapes** in the contract above. The focus
   param is optional (degrades to the plain list); the prefix and route are not.

## Acceptance

- ✅ Every property notification target resolves to a real, refresh-safe route.
- ✅ No new property-side notification read/write code.
- ✅ `pnpm build` green; all property routes dynamic.
