<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Audience } from "./model";
import type { Note } from "./model";
import HelpTip from "@/components/HelpTip.vue";

const props = defineProps<{
  note: Note | null;
  audience: Audience;
  writable: boolean;
  busy: boolean;
  draft: boolean;
  reviewRequired?: boolean;
}>();
const emit = defineEmits<{
  save: [note: Note];
  remove: [note: Note];
  dirty: [dirty: boolean];
  inspect: [];
}>();
const title = ref(props.note?.title ?? "");
const body = ref(props.note?.body ?? "");
const hasContent = computed(() => Boolean(title.value.trim() && body.value.trim()));
const dirty = computed(
  () =>
    title.value.trim() !== (props.note?.title ?? "").trim() ||
    body.value !== (props.note?.body ?? ""),
);
const canSave = computed(() => hasContent.value && dirty.value);
watch(dirty, (value) => emit("dirty", value), { immediate: true });
function resetEditor() {
  title.value = props.note?.title ?? "";
  body.value = props.note?.body ?? "";
}
watch([() => props.note?.title, () => props.note?.body], () => {
  title.value = props.note?.title ?? "";
  body.value = props.note?.body ?? "";
});
function submit() {
  if (!props.writable || props.busy) return;
  if (props.reviewRequired) {
    emit("inspect");
    return;
  }
  if (!canSave.value) return;
  emit("save", {
    id: props.note?.id ?? crypto.randomUUID(),
    title: title.value.trim(),
    body: body.value,
    audience: props.audience,
  });
}
</script>

<template>
  <form class="note-editor" @submit.prevent="submit">
    <div class="section-heading">
      <h3 class="sr-only">{{ note ? "Edit note" : "New note" }}</h3>
      <span class="muted small">{{
        !writable ? "Read-only" : dirty ? "Unsaved edits" : draft ? "Staged preview" : "Committed"
      }}</span>
    </div>
    <fieldset :disabled="!writable || busy">
      <label for="note-title" class="editor-label">Title</label>
      <input
        id="note-title"
        v-model="title"
        placeholder="Untitled note"
        maxlength="120"
        required
        autocomplete="off"
      />
      <label for="note-body" class="editor-label">Content</label>
      <textarea
        id="note-body"
        v-model="body"
        placeholder="Write a note…"
        maxlength="8000"
        rows="4"
        required
      ></textarea>
      <div class="editor-actions">
        <button
          class="button primary"
          type="submit"
          :disabled="!reviewRequired && !canSave"
          :formnovalidate="reviewRequired"
        >
          {{ reviewRequired ? "Inspect history" : draft ? "Stage change" : "Sign & commit" }}
          <span aria-hidden="true">↗</span>
        </button>
        <button
          v-if="note"
          class="text-button danger"
          type="button"
          :disabled="reviewRequired"
          @click="emit('remove', note)"
        >
          {{ draft ? "Stage removal" : "Remove note" }}
        </button>
      </div>
    </fieldset>
    <p v-if="dirty" class="editor-caption">
      Unsaved edits.
      <button class="text-button" type="button" :disabled="busy" @click="resetEditor">
        Undo edits
      </button>
    </p>
    <div class="editor-help">
      How changes are saved
      <HelpTip label="How changes are saved"
        >Add a title and some content to save.
        {{
          draft
            ? "Staged changes stay in memory until you commit. Exports contain only committed history."
            : "Each save appends signed history. Removing a note does not erase its earlier contents."
        }}</HelpTip
      >
    </div>
  </form>
</template>
