import { describe, expect, it } from "vitest";

import {
  HISTORY_ENTRY_TYPE_LABEL_KEY,
  HISTORY_ENTRY_TYPE_OPTIONS,
  MAINTENANCE_OCCURRENCE_STATUS_LABEL_KEY,
  MAINTENANCE_OCCURRENCE_STATUS_OPTIONS,
  MAINTENANCE_RECURRENCE_UNIT_LABEL_KEY,
  MAINTENANCE_RECURRENCE_UNIT_OPTIONS,
  PROJECT_PRIORITY_LABEL_KEY,
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_LABEL_KEY,
  PROJECT_STATUS_OPTIONS,
  PROJECT_TASK_STATUS_LABEL_KEY,
  PROJECT_TASK_STATUS_OPTIONS,
  PROPERTY_ISSUE_SEVERITY_LABEL_KEY,
  PROPERTY_ISSUE_SEVERITY_OPTIONS,
  PROPERTY_ISSUE_STATUS_LABEL_KEY,
  PROPERTY_ISSUE_STATUS_OPTIONS,
} from "./enums";

// Each group pairs its ordered options array with its i18n label-key map.
// `namespace` is the `property.enums.<group>` segment the leaf keys must share.
const GROUPS = [
  {
    name: "projectStatus",
    namespace: "property.enums.projectStatus",
    options: PROJECT_STATUS_OPTIONS,
    labelKeys: PROJECT_STATUS_LABEL_KEY,
  },
  {
    name: "projectPriority",
    namespace: "property.enums.projectPriority",
    options: PROJECT_PRIORITY_OPTIONS,
    labelKeys: PROJECT_PRIORITY_LABEL_KEY,
  },
  {
    name: "taskStatus",
    namespace: "property.enums.taskStatus",
    options: PROJECT_TASK_STATUS_OPTIONS,
    labelKeys: PROJECT_TASK_STATUS_LABEL_KEY,
  },
  {
    name: "recurrenceUnit",
    namespace: "property.enums.recurrenceUnit",
    options: MAINTENANCE_RECURRENCE_UNIT_OPTIONS,
    labelKeys: MAINTENANCE_RECURRENCE_UNIT_LABEL_KEY,
  },
  {
    name: "occurrenceStatus",
    namespace: "property.enums.occurrenceStatus",
    options: MAINTENANCE_OCCURRENCE_STATUS_OPTIONS,
    labelKeys: MAINTENANCE_OCCURRENCE_STATUS_LABEL_KEY,
  },
  {
    name: "historyType",
    namespace: "property.enums.historyType",
    options: HISTORY_ENTRY_TYPE_OPTIONS,
    labelKeys: HISTORY_ENTRY_TYPE_LABEL_KEY,
  },
  {
    name: "issueStatus",
    namespace: "property.enums.issueStatus",
    options: PROPERTY_ISSUE_STATUS_OPTIONS,
    labelKeys: PROPERTY_ISSUE_STATUS_LABEL_KEY,
  },
  {
    name: "issueSeverity",
    namespace: "property.enums.issueSeverity",
    options: PROPERTY_ISSUE_SEVERITY_OPTIONS,
    labelKeys: PROPERTY_ISSUE_SEVERITY_LABEL_KEY,
  },
] as const;

describe("property enum label-key maps", () => {
  it.each(GROUPS)(
    "$name: every option has a label key and there are no extras",
    ({ options, labelKeys }) => {
      const optionKeys = [...options].sort();
      const mapKeys = Object.keys(labelKeys).sort();
      expect(mapKeys).toEqual(optionKeys);
    },
  );

  it.each(GROUPS)(
    "$name: each label key is `<namespace>.<value>`",
    ({ namespace, labelKeys }) => {
      for (const [value, key] of Object.entries(labelKeys)) {
        expect(key).toBe(`${namespace}.${value}`);
      }
    },
  );

  it.each(GROUPS)("$name: has at least one option", ({ options }) => {
    expect(options.length).toBeGreaterThan(0);
  });
});
