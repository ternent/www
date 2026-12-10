import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import InspectorDiagnostics from "@/modules/inspector/InspectorDiagnostics.vue";
import type { Inspection, Verification } from "@/modules/inspector/types";

test.each([
  ["valid", "No Ledger verification findings.", true],
  ["invalid", "Ledger verification did not pass.", false],
  ["unsupported", "Ledger verification is unavailable for this format.", false],
] as const)("empty findings do not override %s integrity", (integrity, message, success) => {
  const inspection: Inspection = {
    verification: {
      integrity: integrity satisfies Verification["integrity"],
      documentId: null,
      head: null,
      checkedCommits: null,
      checkedEntries: null,
      findings: [],
    },
    history: [],
    snapshot: { entries: [] },
  };
  const wrapper = mount(InspectorDiagnostics, { props: { inspection } });
  try {
    expect(wrapper.get(".diagnostic-body").text()).toContain(message);
    expect(wrapper.get(".diagnostic-body").text().includes("✓")).toBe(success);
  } finally {
    wrapper.unmount();
  }
});
