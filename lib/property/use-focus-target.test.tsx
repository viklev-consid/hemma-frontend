import { act, renderHook } from "@testing-library/react";
import { withNuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FOCUS_RING_CLASS,
  focusElementId,
  useFocusTarget,
} from "./use-focus-target";

describe("focusElementId", () => {
  it("namespaces the dom id by param", () => {
    expect(focusElementId("occurrence", "abc")).toBe("focus-occurrence-abc");
    expect(focusElementId("task", "t1")).toBe("focus-task-t1");
  });
});

describe("FOCUS_RING_CLASS", () => {
  it("is a non-empty ring utility", () => {
    expect(FOCUS_RING_CLASS).toContain("ring");
  });
});

describe("useFocusTarget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  function renderWithUrl(searchParams: string, param: string, ready = true) {
    return renderHook(() => useFocusTarget(param, ready), {
      wrapper: withNuqsTestingAdapter({ searchParams }),
    });
  }

  it("exposes the focus id from the query string", () => {
    const { result } = renderWithUrl("?occurrence=o1", "occurrence");
    expect(result.current.focusId).toBe("o1");
  });

  it("highlights the targeted row once it is in the dom, then clears it", () => {
    const row = document.createElement("li");
    row.id = focusElementId("occurrence", "o1");
    const scrollIntoView = vi.fn();
    row.scrollIntoView = scrollIntoView;
    document.body.appendChild(row);

    const { result } = renderWithUrl("?occurrence=o1", "occurrence");

    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(result.current.highlightedId).toBe("o1");

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.highlightedId).toBeNull();
  });

  it("is a no-op when no focus param is present", () => {
    const { result } = renderWithUrl("", "occurrence");
    expect(result.current.focusId).toBeNull();
    expect(result.current.highlightedId).toBeNull();
  });

  it("does not highlight until ready", () => {
    const row = document.createElement("li");
    row.id = focusElementId("task", "t1");
    row.scrollIntoView = vi.fn();
    document.body.appendChild(row);

    const { result } = renderWithUrl("?task=t1", "task", false);
    expect(result.current.highlightedId).toBeNull();
  });
});
