import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import type { GetCurrentUserResponse } from "@/api/generated";
import { fetchBackend, publicUser, refreshSession } from "@/lib/backend";
import {
  getSession,
  hasRefreshableSession,
  hasUsableSession,
  shouldRefreshSession,
  unsealSessionCookie,
  type SessionData,
} from "@/lib/session";
import { SESSION_COOKIE_NAME } from "@/lib/constants";

// Render-safe: NEVER refreshes or writes the cookie. Server Components have a
// read-only cookie store, so `session.save()` here throws "Cookies can only be
// modified in a Server Action or Route Handler." The silent refresh happens in
// `proxy.ts` before render; by the time this runs the cookie already carries a
// fresh token. Returns the session only when it is both refreshable and usable.
export const getUsableServerSession = cache(async () => {
  const session = await getSession();

  if (!hasRefreshableSession(session) || !hasUsableSession(session)) {
    return null;
  }

  return session;
});

// Refresh-and-save variant for Route Handlers, which CAN write cookies. The
// proxy matcher excludes `/api`, so refreshes for API routes happen here.
export const ensureUsableServerSession = cache(async () => {
  const session = await getSession();

  if (!hasRefreshableSession(session)) {
    return null;
  }

  if (!hasUsableSession(session) || shouldRefreshSession(session)) {
    const nextSession = await refreshSession(session);

    if (!nextSession) {
      session.destroy();
      return null;
    }

    Object.assign(session, nextSession);
    await session.save();
  }

  return session;
});

export const getReadonlyServerSession = cache(
  async (): Promise<SessionData | null> => {
    const cookieStore = await cookies();
    const session = await unsealSessionCookie(
      cookieStore.get(SESSION_COOKIE_NAME)?.value,
    );

    if (!session || !hasUsableSession(session)) {
      return null;
    }

    return session;
  },
);

export async function getServerSessionUser() {
  const session = await getReadonlyServerSession();

  if (!session?.user) {
    return null;
  }

  return publicUser(session.user);
}

export async function getServerCurrentUser() {
  const session = await getReadonlyServerSession();

  if (!session) {
    return null;
  }

  const response = await fetchBackend("/v1/users/me", {
    headers: {
      authorization: `Bearer ${session.accessToken}`,
    },
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as GetCurrentUserResponse;
}

export async function requireServerPermission(permission: string) {
  const currentUser = await getServerCurrentUser();

  if (!currentUser?.permissions.includes(permission)) {
    redirect("/app");
  }

  return currentUser;
}
