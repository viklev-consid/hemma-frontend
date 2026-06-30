"use client";

import { useEffect, useState } from "react";
import { useQueryState } from "nuqs";

/**
 * Deep-link focus for list/detail rows (§ Phase 12 — notification deep-linking).
 *
 * A property notification can target a record that lives inside a list (a
 * maintenance occurrence, a project task, a logbook entry). The backend builds
 * the notification href; `safeNotificationHref` preserves its `?query`, so the
 * convention is a focus param on the existing list route rather than a new
 * per-record page:
 *
 *   …/property/maintenance?occurrence=<id>   ?plan=<id>
 *   …/property/projects/<projectId>?task=<id>
 *   …/property/logbook?entry=<id>
 *
 * Refresh-safe by construction: the id lives in the query string, so a hard
 * navigation from a notification and an in-app `<Link>` behave identically. If
 * the target row isn't present (filtered out, paged past, or deleted), nothing
 * happens — the page still resolves, the focus is simply a no-op.
 *
 * Usage:
 *   const { highlightedId } = useFocusTarget("occurrence", !isLoading);
 *   // on each row:
 *   <li id={focusElementId("occurrence", row.id)}
 *       className={cn(base, highlightedId === row.id && FOCUS_RING_CLASS)} />
 */
export function focusElementId(param: string, id: string): string {
  return `focus-${param}-${id}`;
}

/** Transient highlight ring applied to a focused row for {@link HIGHLIGHT_MS}. */
export const FOCUS_RING_CLASS =
  "ring-2 ring-primary ring-offset-2 ring-offset-background transition-shadow";

const HIGHLIGHT_MS = 2500;

export function useFocusTarget(param: string, ready: boolean) {
  const [focusId] = useQueryState(param);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusId || !ready) return;

    const element = document.getElementById(focusElementId(param, focusId));
    if (!element) return;

    // jsdom doesn't implement scrollIntoView; guard so tests/SSR stay quiet.
    if (typeof element.scrollIntoView === "function") {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // The flash can't be derived during render — it fires only once the targeted
    // row exists in the DOM, which we can only know from this effect. The single
    // setState is intentional and self-clearing, not a cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHighlightedId(focusId);
    const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [focusId, param, ready]);

  return { focusId, highlightedId };
}
