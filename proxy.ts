import { NextResponse, type NextRequest } from "next/server";

import { refreshSession } from "@/lib/backend";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import {
  hasRefreshableSession,
  hasUsableSession,
  sealSessionCookie,
  sessionCookieSetOptions,
  shouldRefreshSession,
  unsealSessionCookie,
  type SessionData,
} from "@/lib/session";

const publicRoutes = new Set([
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/confirm-email",
  "/goodbye",
  // Invite landing must be reachable both signed-in (one-click accept)
  // and signed-out (prompt to register/sign in). The page itself
  // branches on session state.
  "/invite",
]);

const publicPrefixes = ["/login/"];

function isPublicRoute(pathname: string) {
  return (
    publicRoutes.has(pathname) ||
    publicPrefixes.some((prefix) => pathname.startsWith(prefix))
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let session = await unsealSessionCookie(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
  );

  // Silent refresh happens HERE, before render. The proxy runs on the Node
  // runtime and can write response cookies; Server Components cannot. Refresh
  // tokens rotate, so `refreshSession` dedupes concurrent calls of the same
  // token to avoid stampeding the backend.
  let refreshedCookie: string | null = null;
  let clearedCookie = false;

  if (
    session &&
    hasRefreshableSession(session) &&
    (!hasUsableSession(session) || shouldRefreshSession(session))
  ) {
    const nextSession = await refreshSession(session);

    if (nextSession) {
      // Merge so fields the refresh response doesn't carry (e.g.
      // hasCompletedOnboarding) survive the rotation.
      const merged: SessionData = { ...session, ...nextSession };
      refreshedCookie = await sealSessionCookie(merged);
      // Update the request so this render reads the fresh token.
      request.cookies.set(SESSION_COOKIE_NAME, refreshedCookie);
      session = merged;
    } else {
      // Refresh failed — sign the request out for this render and clear the
      // cookie in the browser.
      request.cookies.delete(SESSION_COOKIE_NAME);
      session = null;
      clearedCookie = true;
    }
  }

  // Apply the cookie mutation to every response we return, redirects included,
  // so the browser always receives the refreshed (or cleared) cookie.
  const withCookie = (response: NextResponse) => {
    if (refreshedCookie) {
      response.cookies.set(
        SESSION_COOKIE_NAME,
        refreshedCookie,
        sessionCookieSetOptions,
      );
    } else if (clearedCookie) {
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        ...sessionCookieSetOptions,
        maxAge: 0,
      });
    }
    return response;
  };

  // Optimistic routing guard. The access token has already been validated and
  // (if needed) refreshed above.
  const hasSession = Boolean(session && hasRefreshableSession(session));

  if (!hasSession && !isPublicRoute(pathname)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return withCookie(NextResponse.redirect(loginUrl));
  }

  if (
    hasSession &&
    (pathname === "/login" ||
      pathname.startsWith("/login/") ||
      pathname === "/register")
  ) {
    return withCookie(NextResponse.redirect(new URL("/app", request.url)));
  }

  if (
    hasSession &&
    session?.hasCompletedOnboarding !== true &&
    pathname !== "/onboarding" &&
    !isPublicRoute(pathname)
  ) {
    return withCookie(
      NextResponse.redirect(new URL("/onboarding", request.url)),
    );
  }

  return withCookie(NextResponse.next({ request }));
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
