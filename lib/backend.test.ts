import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionData } from "@/lib/session";

// Note: `server-only` is aliased to a stub in vitest.config.ts so this
// server-only module imports cleanly under the test runner.

// Build a token-refresh response body. The access token has no "." segments, so
// `decodeJwt` yields no claims and `sessionFromTokenResponse` falls back to
// `userId` / `accessTokenExpiresAt`.
function tokenResponseBody(refreshToken: string) {
  return {
    userId: "user-1",
    accessToken: "fresh-access-token",
    accessTokenExpiresAt: "2099-01-01T00:00:00.000Z",
    refreshToken,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const session = (refreshToken?: string): SessionData => ({ refreshToken });

describe("refreshSession", () => {
  beforeEach(() => {
    // Force the global-`fetch` path in `backendFetch` (the default
    // `https://localhost` URL routes through node:https instead).
    vi.stubEnv("BACKEND_URL", "https://api.example.test");
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("collapses concurrent refreshes of the same token into one backend call", async () => {
    const gate = deferred<void>();
    const fetchMock = vi.fn(async () => {
      await gate.promise;
      return Response.json(tokenResponseBody("rotated-token"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    // Fire both before the in-flight request resolves.
    const first = refreshSession(session("shared-token"));
    const second = refreshSession(session("shared-token"));

    gate.resolve();
    const [a, b] = await Promise.all([first, second]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Both callers receive the same refreshed session.
    expect(a?.accessToken).toBe("fresh-access-token");
    expect(b?.accessToken).toBe("fresh-access-token");
    expect(a).toEqual(b);
  });

  it("makes a fresh backend call once the in-flight refresh has settled", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(tokenResponseBody("rotated-token")),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    await refreshSession(session("shared-token"));
    await refreshSession(session("shared-token"));

    // The map entry is deleted on settle, so the second call is not deduped.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not dedupe refreshes for different tokens", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(tokenResponseBody("rotated-token")),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    await Promise.all([
      refreshSession(session("token-a")),
      refreshSession(session("token-b")),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null without calling the backend when there is no refresh token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    expect(await refreshSession(session(undefined))).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns null and clears the in-flight entry when the backend responds non-OK", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ title: "Unauthorized" }, { status: 401 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    expect(await refreshSession(session("shared-token"))).toBeNull();
    // A retry is allowed after a failed refresh (entry was cleared).
    expect(await refreshSession(session("shared-token"))).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns null when the fetch itself rejects (network error / timeout)", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fetchMock);

    const { refreshSession } = await import("@/lib/backend");

    expect(await refreshSession(session("shared-token"))).toBeNull();
    // Entry cleared on rejection too, so a subsequent attempt re-hits.
    expect(await refreshSession(session("shared-token"))).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
