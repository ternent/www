<script setup lang="ts">
import { computed, ref } from "vue";
import { short, format, record, type Inspection } from "./types";

const props = defineProps<{
  inspection: Inspection;
  view: "entry" | "history" | "json" | "verification";
  entryId: string | null;
  commitId: string | null;
  raw: string;
  busy: boolean;
}>();
const emit = defineEmits<{
  "select-entry": [id: string];
  "select-commit": [id: string];
  verify: [];
  copy: [];
}>();
const report = computed(() => props.inspection.verification);
const runtime = computed(() => props.inspection.concord);
const snapshot = computed(() => props.inspection.snapshot);
const entry = computed(() => snapshot.value?.entries.find((item) => item.id === props.entryId));
const commit = computed(
  () =>
    props.inspection.history.find((item) => item.id === props.commitId) ??
    props.inspection.history.at(-1),
);
const findings = computed(() => report.value.findings);
const historyLimit = ref(100);
const entryLimit = ref(100);
const visibleHistory = computed(() => props.inspection.history.slice(-historyLimit.value));
const encrypted = computed(
  () =>
    entry.value?.kind === "concord" &&
    record(entry.value.payload) &&
    (entry.value.payload.op === "encrypted" || entry.value.payload.op === "grant"),
);
const readable = computed(() =>
  encrypted.value
    ? "Encrypted payload. Its contents are not inferred from application state."
    : entry.value?.payload,
);
const publicFields = computed(() => {
  const payload = entry.value?.payload;
  if (entry.value?.kind !== "concord" || !record(payload)) return [];
  return [
    ["op", "Recorded operation"],
    ["model", "Declared model"],
    ["name", "Permission name"],
    ["recipient", "Declared recipient"],
    ["permission", "Protecting permission"],
    ["to", "Grant target"],
  ].flatMap(([key, label]) =>
    typeof payload[key!] === "string" ? [{ label, value: payload[key!] as string }] : [],
  );
});
const prettyDate = (input: string) => {
  const date = new Date(input);
  return Number.isFinite(date.getTime())
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : input;
};
</script>

<template>
  <section v-if="view === 'entry'" class="entry-inspector" aria-label="Entry inspector">
    <div class="section-heading">
      <h2 tabindex="-1">Entry inspector</h2>
      <span class="eyebrow">Stored records</span>
    </div>
    <template v-if="entry">
      <dl class="compact-facts">
        <div>
          <dt>{{ report.integrity === "valid" ? "Entry ID" : "Source location" }}</dt>
          <dd class="mono" :title="entry.id">{{ short(entry.id, 22) }}</dd>
        </div>
        <div>
          <dt>Kind</dt>
          <dd>{{ entry.kind }}</dd>
        </div>
      </dl>
      <dl v-if="publicFields.length" class="compact-facts">
        <div v-for="field in publicFields" :key="field.label">
          <dt>{{ field.label }}</dt>
          <dd class="mono">{{ field.value }}</dd>
        </div>
      </dl>
      <p v-if="publicFields.length" class="small muted">
        Public fields as recorded. Concord acceptance is not evaluated in this record view.
      </p>
      <div class="code-heading readable-heading">
        <h3>{{ encrypted ? "Protected payload" : "Recorded payload" }}</h3>
        <span class="status-label" :class="{ muted: encrypted }">{{
          encrypted ? "Encrypted" : "Stored JSON"
        }}</span>
      </div>
      <pre class="code-block readable-code" tabindex="0">{{ format(readable) }}</pre>
      <div class="code-heading stored-heading">
        <h3>Stored entry</h3>
        <span class="eyebrow">Decoded stored record</span>
      </div>
      <pre class="code-block stored-code" tabindex="0">{{ format(entry.record) }}</pre>
    </template>
    <div v-else class="inspector-empty">
      <span class="empty-symbol" aria-hidden="true">{ }</span>
      <p>No entry selected.</p>
      <p class="muted small">
        Select an entry, or open the source to inspect the original document.
      </p>
    </div>
    <div class="inspector-footnote">
      <p>
        {{
          encrypted
            ? "Encrypted content remains protected; metadata is visible to anyone holding the file."
            : "Recorded payloads are shown as stored. Integrity does not establish application semantics."
        }}
      </p>
    </div>
  </section>

  <section v-else-if="view === 'history'" class="document-panel">
    <div class="panel-heading">
      <div>
        <h2>History records</h2>
      </div>
      <span class="pill" :class="{ warning: report.integrity !== 'valid' }">{{
        report.integrity === "valid" ? "Verified history" : "Untrusted inspection"
      }}</span>
    </div>
    <div class="history-grid">
      <ol class="history-list">
        <li v-for="(item, index) in visibleHistory" :key="item.id">
          <button
            class="history-row"
            :class="{ selected: commit?.id === item.id }"
            @click="emit('select-commit', item.id)"
          >
            <span class="history-number">{{
              String(inspection.history.length - visibleHistory.length + index + 1).padStart(2, "0")
            }}</span
            ><span
              ><strong>{{ short(item.author) }}</strong
              ><span class="mono small">{{ short(item.id, 18) }}</span></span
            ><span class="history-time"
              >{{ prettyDate(item.createdAt)
              }}<small
                >{{ item.entries.length }}
                {{ item.entries.length === 1 ? "entry" : "entries" }}</small
              ></span
            >
          </button>
        </li>
        <li v-if="inspection.history.length > historyLimit">
          <button class="text-button" @click="historyLimit += 100">Show older commits</button>
        </li>
      </ol>
      <div v-if="commit" class="commit-detail">
        <div class="section-heading">
          <h3>Commit record</h3>
          <span class="eyebrow">{{ commit.entries.length }} entries</span>
        </div>
        <pre class="code-block" tabindex="0">{{ format(commit.record) }}</pre>
        <h3 class="spaced-heading">Included entries</h3>
        <button
          v-for="item in commit.entries.slice(0, entryLimit)"
          :key="item.id"
          class="entry-link mono"
          :disabled="busy"
          @click="emit('select-entry', item.id)"
        >
          {{ short(item.id, 28) }} <span aria-hidden="true">↗</span>
        </button>
        <button
          v-if="commit.entries.length > entryLimit"
          class="text-button"
          @click="entryLimit += 100"
        >
          Show more entries
        </button>
      </div>
      <div v-else class="empty-state">
        <h3>No history available</h3>
        <p>Open the source and verification views to inspect this input.</p>
      </div>
    </div>
  </section>

  <section v-else-if="view === 'json'" class="document-panel">
    <div class="panel-heading">
      <div>
        <h2>Original source</h2>
      </div>
      <button class="button subtle" :disabled="busy" @click="emit('copy')">Copy JSON</button>
    </div>
    <p class="muted panel-description">Original source. Inspection never rewrites your file.</p>
    <label class="sr-only" for="raw-json">Original document source</label
    ><textarea id="raw-json" class="raw-editor" :value="raw" readonly spellcheck="false"></textarea>
  </section>

  <section v-else class="document-panel">
    <div class="panel-heading">
      <div>
        <h2>Verification</h2>
      </div>
      <button class="button subtle" :disabled="busy" @click="emit('verify')">
        Recheck <span aria-hidden="true">↻</span>
      </button>
    </div>
    <div class="verification-banner" :class="{ invalid: report.integrity !== 'valid' }">
      <span class="verification-mark" aria-hidden="true">{{
        report.integrity === "valid" ? "✓" : "!"
      }}</span>
      <div>
        <h3>
          {{
            report.integrity === "valid"
              ? "Signed history verified"
              : "History verification did not pass"
          }}
        </h3>
        <p>
          {{
            report.integrity === "valid"
              ? "Read access and replay are checked separately below."
              : "These records are untrusted inspection evidence. Source locations are not verified IDs. See the findings below."
          }}
        </p>
      </div>
    </div>
    <dl class="verification-list">
      <div>
        <dt>History integrity</dt>
        <dd>{{ report.integrity }}</dd>
      </div>
      <div>
        <dt>Application replay</dt>
        <dd>{{ runtime ? "Supplied reader result" : "Not run" }}</dd>
      </div>
      <div>
        <dt>Unreadable encrypted batches</dt>
        <dd>{{ runtime?.unreadable ?? "Not evaluated" }}</dd>
      </div>
      <div>
        <dt>Rejected commits for this reader</dt>
        <dd>{{ runtime?.rejected.length ?? "Not evaluated" }}</dd>
      </div>
      <div>
        <dt>Freshness</dt>
        <dd>Not established</dd>
      </div>
      <div>
        <dt>Other recipients’ decryptability</dt>
        <dd>Not established</dd>
      </div>
      <div>
        <dt>Verified commits / entries</dt>
        <dd>{{ report.checkedCommits ?? "Unknown" }} / {{ report.checkedEntries ?? "Unknown" }}</dd>
      </div>
    </dl>
    <details v-if="runtime" class="verification-help">
      <summary>Reader application state · committed snapshot</summary>
      <p>Supplied by the example session for this document and head. Drafts are excluded.</p>
      <pre class="code-block" tabindex="0">{{ format(runtime.state) }}</pre>
      <h3>Accepted permissions and grants for this reader</h3>
      <pre class="code-block" tabindex="0">{{
        format({ permissions: runtime.permissions, grants: runtime.grants })
      }}</pre>
      <h3>Reader-relative rejections</h3>
      <pre class="code-block" tabindex="0">{{ format(runtime.rejected) }}</pre>
    </details>
    <details class="verification-help">
      <summary>What does verification prove?</summary>
      <p>
        Signatures are checked against the public keys in the file; they do not establish who you
        should trust. “Readable” replay covers the events this identity can decrypt. A valid file
        alone does not prove it is the newest copy. Other recipients’ ability to decrypt is not
        proved by this reader.
      </p>
    </details>
    <div v-if="findings.length" class="findings">
      <h3>Findings</h3>
      <pre v-for="(finding, index) in findings" :key="index" class="code-block" tabindex="0">{{
        format(finding)
      }}</pre>
    </div>
    <p v-else class="no-findings">
      <span aria-hidden="true">✓</span> No Ledger verification findings. Application validity is
      separate.
    </p>
  </section>
</template>
