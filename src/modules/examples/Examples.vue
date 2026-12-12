<script setup lang="ts">
import { record } from "../inspector/types";
import "./examples.css";
import { computed, onMounted, ref, shallowRef, triggerRef } from "vue";
import { useRouter } from "vue-router";
import type { Audience } from "./model";
import { actors, NotesSession, short, type ActorId } from "./session";
import type { Note } from "./model";
import { packageVersions } from "@/app/config/packages";
import NoteEditor from "./NoteEditor.vue";
import HelpTip from "@/components/HelpTip.vue";
import { sendToInspector } from "../inspector/handoff";

const router = useRouter();
const app = shallowRef<NotesSession | null>(null);
const busy = ref(true);
const editorDirty = ref(false);
const notice = ref("Generating demo identities and a signed document…");
const isError = ref(false);
const saveNeedsReview = ref(false);
const lastCommittedHead = ref<string | null>(null);
const audience = ref<Audience>("document");
const selectedNoteId = ref<string | null>("welcome");
const report = computed(() => {
  return app.value?.inspection();
});
const justCommitted = computed(() =>
  Boolean(
    lastCommittedHead.value && !isError.value && report.value?.head === lastCommittedHead.value,
  ),
);
const state = computed(() => {
  return app.value?.state;
});
const draft = computed(() => {
  return app.value?.draft;
});
const projection = computed(() => draft.value?.state ?? state.value);
const notes = computed(
  () => projection.value?.notes.filter((note) => note.audience === audience.value) ?? [],
);
const selectedNote = computed(
  () => notes.value.find((note) => note.id === selectedNoteId.value) ?? null,
);
const groups = computed(() => app.value?.groups ?? []);
const writable = computed(() => {
  return app.value?.canWrite(audience.value) ?? false;
});
const lockedInGroup = computed(() => app.value?.protectedBatches(audience.value) ?? 0);
const currentActor = computed(() => actors.find((actor) => actor.id === app.value?.reader));
const canGrant = computed(
  () =>
    audience.value !== "document" &&
    app.value?.reader !== "none" &&
    app.value?.canDecrypt(audience.value),
);
const bobIsMember = computed(
  () =>
    app.value
      ?.grants(audience.value)
      .some((grant) => grant.to === app.value?.publicIdentity("bob")?.id) ?? false,
);
async function run(operation: () => Promise<unknown>, message: string, preserveEdits = false) {
  if (busy.value) return;
  const previousHead = app.value?.history.head;
  lastCommittedHead.value = null;
  busy.value = true;
  isError.value = false;
  try {
    await operation();
    const nextHead = app.value?.history.head;
    if (previousHead && nextHead && nextHead !== previousHead) lastCommittedHead.value = nextHead;
    notice.value = message;
  } catch (cause) {
    isError.value = true;
    notice.value = cause instanceof Error ? cause.message : "The operation failed.";
    if (preserveEdits) {
      saveNeedsReview.value = true;
      notice.value += " Your edits are still here. Review history before retrying.";
    }
  } finally {
    triggerRef(app);
    busy.value = false;
  }
}
async function start() {
  busy.value = true;
  lastCommittedHead.value = null;
  try {
    app.value = await NotesSession.create();
    audience.value = "document";
    selectedNoteId.value = "welcome";
    notice.value = "Ready. Try a different reader to explore access.";
    isError.value = false;
    saveNeedsReview.value = false;
  } catch (cause) {
    notice.value = cause instanceof Error ? cause.message : "Could not create the demo.";
    isError.value = true;
  } finally {
    triggerRef(app);
    busy.value = false;
  }
}
onMounted(start);
function selectGroup(id: Audience) {
  audience.value = id;
  selectedNoteId.value = projection.value?.notes.find((note) => note.audience === id)?.id ?? null;
}
function switchReader(reader: ActorId) {
  void run(
    () => app.value!.switchReader(reader),
    `Reading as ${actors.find((actor) => actor.id === reader)!.name}. The stored document is unchanged.`,
  );
}
function save(note: Note) {
  void run(
    async () => {
      await app.value!.put(note);
      selectedNoteId.value = note.id;
    },
    app.value!.mode === "draft"
      ? "Change staged in memory. Exported history is unchanged."
      : "Entry committed. The signed history has a new head.",
    true,
  );
}
async function inspectExample(target = "/inspect") {
  if (!app.value || busy.value) return;
  let refreshed = !saveNeedsReview.value;
  if (saveNeedsReview.value) {
    busy.value = true;
    try {
      await app.value.refreshHistory();
      refreshed = true;
    } catch (cause) {
      notice.value = cause instanceof Error ? cause.message : "Could not refresh history.";
      // Inspection still verifies the committed bytes when the local refresh cannot finish.
    } finally {
      busy.value = false;
    }
  }
  let bytes: Uint8Array;
  try {
    bytes = app.value.handle.export();
  } catch (cause) {
    isError.value = true;
    notice.value = cause instanceof Error ? cause.message : "Could not read committed history.";
    return;
  }
  const report = app.value.inspection();
  const selectedEntry = app.value.history.commits
    .flatMap((commit) => commit.entries)
    .filter((entry) => {
      const payload = entry.payload;
      if (!record(payload)) return false;
      if (audience.value !== "document")
        return (
          payload.op === "encrypted" &&
          payload.permission === app.value!.permissionIds[audience.value]
        );
      return payload.op === "events";
    })
    .at(-1);
  sendToInspector({
    bytes,
    name: "concord-document.json",
    entryId: selectedEntry?.id,
    context: report
      ? { label: `Example snapshot · ${currentActor.value?.name}`, report }
      : undefined,
  });
  const failure = await router.push(target);
  if (!failure && refreshed && saveNeedsReview.value) {
    saveNeedsReview.value = false;
    isError.value = false;
    notice.value = "History opened for review. Your edits are still here.";
  }
}
function exportDocument() {
  if (!app.value) return;
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(app.value.export())], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "concord-document.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notice.value = draft.value
    ? "Exported committed history. The staged preview is not in the file."
    : "Exported the committed document. No identity secrets are included.";
  isError.value = false;
}
function reset() {
  if (
    confirm(
      "Start a fresh demo? This clears the current document, staged edits and all demo identities from this tab.",
    )
  )
    void start();
}
</script>

<template>
  <div class="concord-examples document-workbench examples-workbench" :aria-busy="busy">
    <div v-if="!app" class="loading-state">
      <span class="loading-glyph" aria-hidden="true">{{ isError ? "!" : "{ }" }}</span>
      <h2>{{ isError ? "Couldn’t open the example" : "Opening your document" }}</h2>
      <p :role="isError ? 'alert' : 'status'">{{ notice }}</p>
      <button v-if="isError" class="button primary" @click="start">Try again</button>
    </div>
    <section v-else class="main" aria-label="Example document">
      <header class="intro">
        <div class="document-title"><h2>Portable notes</h2></div>
        <div class="reader-control">
          <label for="notes-reader">Read as</label>
          <select
            id="notes-reader"
            class="mobile-reader"
            :value="app.reader"
            :disabled="busy || saveNeedsReview || !!draft || editorDirty"
            @change="switchReader(($event.target as HTMLSelectElement).value as ActorId)"
          >
            <option v-for="actor in actors" :key="actor.id" :value="actor.id">
              {{ actor.name }}
            </option>
          </select>
          <div class="reader-options" role="group" aria-label="Read as">
            <button
              v-for="actor in actors"
              :key="actor.id"
              type="button"
              :aria-pressed="app.reader === actor.id"
              :disabled="busy || saveNeedsReview || !!draft || editorDirty"
              @click="switchReader(actor.id)"
            >
              {{ actor.name }}
            </button>
          </div>
          <HelpTip label="About readers"
            >Switch readers to see what their keys unlock. Keys do not grant writing
            authority.</HelpTip
          >
        </div>
        <div class="document-actions">
          <button
            class="button subtle"
            data-test="export-document"
            :disabled="busy || saveNeedsReview"
            @click="exportDocument"
          >
            Export ↗
          </button>
          <button
            class="button subtle"
            data-test="inspect-document"
            aria-label="Inspect document"
            :disabled="busy"
            @click="inspectExample()"
          >
            Inspect ↗
          </button>
        </div>
      </header>

      <div class="content-grid">
        <section class="notes-panel" aria-label="Readable notes">
          <nav class="collections-nav" aria-label="Collections">
            <button
              v-for="group in groups"
              :key="group.audience"
              class="group-button"
              :class="{ active: audience === group.audience }"
              :aria-pressed="audience === group.audience"
              :disabled="
                busy || saveNeedsReview || !!draft || (editorDirty && audience !== group.audience)
              "
              @click="selectGroup(group.audience)"
            >
              {{ app.groupName(group.audience) }}
            </button>
          </nav>
          <div class="panel-heading">
            <h2>{{ app.groupName(audience) }}</h2>
            <button
              class="new-entry"
              aria-label="New note"
              :disabled="busy || saveNeedsReview || !writable || editorDirty"
              @click="selectedNoteId = null"
            >
              +
            </button>
          </div>
          <div v-if="notes.length" class="entry-list">
            <button
              v-for="note in notes"
              :key="note.id"
              class="entry-row"
              :disabled="editorDirty && selectedNoteId !== note.id"
              :class="{ selected: selectedNoteId === note.id }"
              :aria-pressed="selectedNoteId === note.id"
              @click="selectedNoteId = note.id"
            >
              <span class="entry-copy"
                ><strong>{{ note.title }}</strong
                ><span>{{ note.body || "An empty note." }}</span></span
              >
            </button>
          </div>
          <div v-else class="empty-state">
            <p>
              {{
                lockedInGroup ? "Encrypted contents" : !state ? "Inspection only" : "No notes yet"
              }}
            </p>
          </div>
          <div v-if="lockedInGroup" class="locked-summary">
            <strong
              >{{ lockedInGroup }} encrypted {{ lockedInGroup === 1 ? "batch" : "batches" }}</strong
            ><HelpTip label="About encrypted batches"
              >Note counts and contents are unknown without the key. Public metadata remains
              inspectable.</HelpTip
            >
          </div>
        </section>
        <section class="editor-panel" aria-label="Note editor">
          <div class="editor-toolbar">
            <span class="small muted"
              >{{ audience === "document" ? "Plaintext" : "Encrypted"
              }}{{ !writable ? " · read-only" : "" }}</span
            >
            <details class="group-access">
              <summary>Access</summary>
              <div class="access-content">
                <template v-if="audience === 'document'"
                  ><p>Anyone with the file can read. Alice and Bob can edit.</p></template
                >
                <template v-else>
                  <div class="member-stack">
                    <span
                      v-for="grant in app.grants(audience)"
                      :key="grant.entry"
                      class="member-pill"
                      >{{ app.actorName(grant.to)
                      }}<span class="small muted"> · granted key</span></span
                    >
                  </div>
                  <p>
                    {{
                      audience === "private"
                        ? "Only Alice can edit this notebook."
                        : "Alice and Bob can edit this collection."
                    }}
                  </p>
                  <p class="grant-caution">
                    Sharing the key includes earlier history and cannot be retracted.
                  </p>
                  <button
                    class="text-button"
                    :disabled="
                      busy || saveNeedsReview || !canGrant || bobIsMember || !!draft || editorDirty
                    "
                    @click="
                      run(
                        () => app!.grantBob(audience),
                        'Bob granted the key, including earlier encrypted batches.',
                      )
                    "
                  >
                    {{ bobIsMember ? "Bob has a recorded grant" : "Grant Bob the key" }}
                  </button>
                  <HelpTip label="About recorded grants"
                    >A recorded grant does not prove its recipient recovered the key. Future
                    confidentiality changes need a new permission.</HelpTip
                  >
                </template>
              </div>
            </details>
          </div>
          <div v-if="!state || (lockedInGroup && !notes.length)" class="empty-state locked-editor">
            <h3>{{ !state ? "Inspection only" : "Locked for this reader" }}</h3>
            <p>
              {{
                !state
                  ? "Open Inspector to check this document."
                  : "Encrypted contents and note counts are unknown."
              }}
            </p>
            <button class="button subtle" @click="inspectExample('/inspect/json')">
              Inspect public metadata ↗
            </button>
          </div>
          <NoteEditor
            v-else
            :key="`${audience}:${selectedNoteId}`"
            :note="selectedNote"
            :audience="audience"
            :writable="writable"
            :busy="busy"
            :draft="app.mode === 'draft'"
            :review-required="saveNeedsReview"
            @inspect="inspectExample('/inspect/history')"
            @dirty="editorDirty = $event"
            @save="save"
            @remove="
              (note) =>
                run(
                  () => app!.remove(note),
                  app!.mode === 'draft'
                    ? 'Removal staged. History unchanged.'
                    : 'Note removed. Earlier history remains.',
                )
            "
          />
        </section>
      </div>
      <div class="commit-strip">
        <label class="auto-commit"
          ><input
            type="checkbox"
            :checked="app.mode === 'immediate'"
            :disabled="busy || saveNeedsReview || !!draft || editorDirty"
            @change="
              run(
                () =>
                  app!.setMode(($event.target as HTMLInputElement).checked ? 'immediate' : 'draft'),
                'Authoring mode updated.',
              )
            "
          />Auto-commit</label
        >
        <HelpTip label="About commits"
          >Each save signs a commit. Turn off to stage changes, then commit them together. Exports
          include only committed history.</HelpTip
        >
        <span class="commit-summary">{{
          busy
            ? "Working locally…"
            : draft
              ? `${draft.events.length} staged ${draft.events.length === 1 ? "event" : "events"}`
              : app.mode === "draft"
                ? "Changes will be staged"
                : "History up to date"
        }}</span>
        <template v-if="draft"
          ><button
            class="button subtle"
            :disabled="busy || saveNeedsReview || editorDirty"
            @click="run(() => app!.discard(), 'Staged changes discarded.')"
          >
            Discard</button
          ><button
            class="button primary"
            :disabled="busy || saveNeedsReview || editorDirty"
            @click="run(() => app!.commit(), 'Staged changes committed together.')"
          >
            {{ busy ? "Committing…" : "Commit changes" }}
          </button></template
        >
      </div>
      <div class="workspace-status">
        <div
          v-if="busy || isError"
          class="notice"
          :class="{ error: isError }"
          :role="isError ? 'alert' : 'status'"
        >
          <span>{{ busy ? "Working locally…" : notice }}</span
          ><button v-if="isError" class="text-button" @click="inspectExample('/inspect/history')">
            Inspect history ↗
          </button>
        </div>
        <div v-else class="sr-only" role="status">{{ notice }}</div>
        <div class="status-strip">
          <span
            class="status-label"
            :class="{ warning: !report || saveNeedsReview, verified: !!report && !saveNeedsReview }"
            >{{
              saveNeedsReview
                ? "Save status needs review"
                : report
                  ? "History verified"
                  : "Inspection only"
            }}</span
          ><span>{{ projection?.notes.length ?? "—" }} readable notes</span
          ><span>{{ report?.unreadable ?? "—" }} unreadable batches</span
          ><span
            :key="lastCommittedHead ?? 'head'"
            class="head-label mono"
            :class="{ 'just-committed': justCommitted }"
            :title="report?.head ?? ''"
            >head {{ report?.head ? short(report.head, 10) : "unavailable" }}</span
          >
        </div>
      </div>
      <div class="example-help">
        <span class="small muted">Runs in your browser</span>
        <details class="demo-help">
          <summary>About this example</summary>
          <p>
            Demo readers and keys stay in memory. Switching readers changes what can be read, not
            the file.
          </p>
          <p>
            Commits use ML-DSA-65 signatures. Shared and private notes use age hybrid ML-KEM-768 +
            X25519 permission keys; grants share those keys with the selected identities.
          </p>
          <p>
            Inspect opens committed history as the selected reader. Unfinished edits stay here.
            Exports include public keys, but never private keys or reader context.
          </p>
          <a :href="`https://www.npmjs.com/package/@ternent/concord/v/${packageVersions.concord}`"
            >Concord {{ packageVersions.concord }} ↗</a
          >
        </details>
        <button class="text-button" :disabled="busy" @click="reset">Start fresh</button>
      </div>
    </section>
  </div>
</template>
