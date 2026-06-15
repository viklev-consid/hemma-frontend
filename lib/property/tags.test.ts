import { describe, expect, it } from "vitest";

import type { PropertyTagResponse } from "@/api/generated";

import {
  sameTagIdSet,
  sortTagsByName,
  tagIdsFilterParam,
  visibleTagOptions,
} from "./tags";

function tag(
  tagId: string,
  name: string,
  isArchived = false,
): PropertyTagResponse {
  return {
    tagId,
    householdId: "00000000-0000-0000-0000-000000000099",
    name,
    color: null,
    isArchived,
  };
}

describe("sortTagsByName", () => {
  it("sorts case-insensitively without mutating the input", () => {
    const input = [tag("1", "roof"), tag("2", "Attic"), tag("3", "basement")];
    const sorted = sortTagsByName(input);
    expect(sorted.map((t) => t.name)).toEqual(["Attic", "basement", "roof"]);
    expect(input.map((t) => t.name)).toEqual(["roof", "Attic", "basement"]);
  });
});

describe("visibleTagOptions", () => {
  it("excludes archived tags by default", () => {
    const options = visibleTagOptions(
      [tag("1", "Kitchen"), tag("2", "Old", true)],
      [],
    );
    expect(options.map((t) => t.tagId)).toEqual(["1"]);
  });

  it("keeps an archived tag when it is currently selected", () => {
    const options = visibleTagOptions(
      [tag("1", "Kitchen"), tag("2", "Old", true)],
      ["2"],
    );
    expect(options.map((t) => t.tagId)).toEqual(["1", "2"]);
  });
});

describe("sameTagIdSet", () => {
  it("is order-independent", () => {
    expect(sameTagIdSet(["a", "b"], ["b", "a"])).toBe(true);
  });

  it("detects differing membership and length", () => {
    expect(sameTagIdSet(["a"], ["a", "b"])).toBe(false);
    expect(sameTagIdSet(["a", "b"], ["a", "c"])).toBe(false);
  });
});

describe("tagIdsFilterParam", () => {
  it("returns undefined for an empty selection", () => {
    expect(tagIdsFilterParam([])).toBeUndefined();
  });

  it("returns a copy of the ids when non-empty", () => {
    const ids = ["a", "b"];
    const param = tagIdsFilterParam(ids);
    expect(param).toEqual(["a", "b"]);
    expect(param).not.toBe(ids);
  });
});
