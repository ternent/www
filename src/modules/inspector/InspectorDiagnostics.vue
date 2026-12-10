<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Inspection } from "./types";
import { format } from "./types";
import InspectorAbout from "./InspectorAbout.vue";
const props = defineProps<{
  inspection: Inspection | null;
  contextLabel?: string;
  example?: boolean;
}>();
const expanded = ref(true);
const active = ref(props.inspection ? "findings" : "about");
watch(
  () => props.inspection,
  (inspection) => {
    if (!inspection && active.value === "findings") active.value = "about";
  },
);
const views = computed(() => [
  ...(props.inspection ? [{ id: "findings", label: "Findings" }] : []),
  { id: "trust", label: "What does verification prove?" },
  { id: "about", label: "About inspection" },
]);
</script>
<template>
  <section class="inspector-diagnostics">
    <div class="diagnostic-heading">
      <div class="diagnostic-views">
        <button
          v-for="item in views"
          :key="item.id"
          type="button"
          :aria-pressed="active === item.id && expanded"
          @click="
            active = item.id;
            expanded = true;
          "
        >
          {{ item.label
          }}<span v-if="item.id === 'findings' && inspection" class="diagnostic-count">{{
            inspection.verification.findings.length
          }}</span>
        </button>
      </div>
      <button
        class="diagnostic-toggle"
        type="button"
        aria-label="About inspection"
        :aria-expanded="expanded"
        aria-controls="inspector-diagnostic-body"
        @click="expanded = !expanded"
      >
        <span aria-hidden="true">{{ expanded ? "−" : "+" }}</span>
      </button>
    </div>
    <div v-if="expanded" id="inspector-diagnostic-body" class="diagnostic-body">
      <div v-if="active === 'findings' && inspection">
        <div v-if="inspection.verification.findings.length" class="findings">
          <h3>Findings</h3>
          <pre
            v-for="(finding, index) in inspection.verification.findings"
            :key="index"
            class="code-block"
            tabindex="0"
            >{{ format(finding) }}</pre>
        </div>
        <p v-else-if="inspection.verification.integrity === 'valid'" class="no-findings">
          <span aria-hidden="true">✓</span> No Ledger verification findings. Application validity is
          separate.
        </p>
        <p v-else-if="inspection.verification.integrity === 'unsupported'">
          Ledger verification is unavailable for this format.
        </p>
        <p v-else>Ledger verification did not pass. No further findings were returned.</p>
      </div>
      <template v-else-if="active === 'trust'">
        <details class="verification-help" open>
          <summary>What does verification prove?</summary>
          <p>
            Signatures are checked against the public keys in the file; they do not establish who
            you should trust. “Readable” replay covers the events this identity can decrypt. A valid
            file alone does not prove it is the newest copy. Other recipients’ ability to decrypt is
            not proved by this reader.
          </p>
        </details>
      </template>
      <InspectorAbout v-else :context-label="contextLabel" :example="example" open />
    </div>
  </section>
</template>
