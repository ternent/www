<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import HelpTip from "@/components/HelpTip.vue";
import { folderPath, readDirectory, type DirectoryEntry } from "./directory";

const props = defineProps<{
  root: string;
  folder: string;
  fetch: typeof fetch;
  disabled: boolean;
  activeUrl?: string;
  version: number;
  rootLabel?: string;
  exclude?: string[];
}>();
const emit = defineEmits<{ navigate: [url: string]; open: [url: string] }>();
const entries = shallowRef<DirectoryEntry[]>([]);
const loading = ref(false);
const error = ref("");
const path = computed(() => folderPath(props.root, props.folder));
const visibleEntries = computed(() =>
  entries.value.filter((entry) => !props.exclude?.includes(entry.url)),
);
let request = 0;
onScopeDispose(() => request++);
async function load() {
  const current = ++request;
  loading.value = true;
  error.value = "";
  entries.value = [];
  try {
    folderPath(props.root, props.folder);
    const next = await readDirectory(props.folder, props.fetch);
    if (current === request) entries.value = next;
  } catch (cause) {
    if (current === request)
      error.value = cause instanceof Error ? cause.message : "Could not read this folder.";
  } finally {
    if (current === request) loading.value = false;
  }
}
watch(() => [props.root, props.folder, props.fetch, props.version], load, { immediate: true });
</script>

<template>
  <section class="solid-directory" aria-label="Pod files" :aria-busy="loading">
    <header class="directory-heading">
      <h2>Files</h2>
      <div>
        <HelpTip label="About files in your Pod"
          >Folders and files come from Solid. Click a file to open it; only a verified Ternent to-do
          document can become your list.</HelpTip
        ><button
          class="button quiet"
          type="button"
          aria-label="Refresh folder"
          :disabled="disabled || loading"
          @click="load"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 7v5h-5M4 17v-5h5M19 11a7 7 0 0 0-12-5l-3 3m16 6-3 3a7 7 0 0 1-12-5" />
          </svg>
        </button>
      </div>
    </header>
    <nav class="directory-path" aria-label="Folder path">
      <template v-for="(part, index) in path" :key="part.url"
        ><span v-if="index" aria-hidden="true">/</span
        ><button
          type="button"
          :aria-current="index === path.length - 1 ? 'location' : undefined"
          :disabled="disabled || loading || index === path.length - 1"
          @click="emit('navigate', part.url)"
        >
          {{ index === 0 ? rootLabel || part.name : part.name }}
        </button></template
      >
    </nav>
    <p v-if="loading" class="directory-message" role="status">Loading files…</p>
    <div v-else-if="error" class="directory-error" role="alert">
      <p>{{ error }}</p>
      <button class="button subtle" type="button" :disabled="disabled" @click="load">
        Retry folder
      </button>
    </div>
    <p v-else-if="!visibleEntries.length" class="directory-message" role="status">
      This folder is empty.
    </p>
    <ul v-else class="directory-entries">
      <li v-for="entry in visibleEntries" :key="entry.url">
        <button
          type="button"
          class="directory-entry"
          :aria-label="entry.folder ? `Open folder ${entry.name}` : `Open ${entry.name}`"
          :aria-current="entry.url === activeUrl ? 'true' : undefined"
          :disabled="disabled"
          @click="entry.folder ? emit('navigate', entry.url) : emit('open', entry.url)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="entry.folder" d="M3 7V5h6l2 2h10v13H3V7Z" />
            <path v-else d="M6 3h8l4 4v14H6V3Zm8 0v5h4M9 12h6M9 16h6" /></svg
          ><span>{{ entry.name }}</span><span v-if="entry.folder" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.directory-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.directory-heading h2 {
  font-size: 19px;
}
.directory-heading > div {
  display: flex;
  align-items: center;
}
.directory-heading .button {
  padding: 8px;
}
svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  flex-shrink: 0;
}
.directory-path {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 6px;
  margin: 12px 0 16px;
  font-size: 14px;
  color: var(--muted);
}
.directory-path button {
  border: 0;
  padding: 8px 0;
  min-height: 36px;
  border-radius: 4px;
  background: transparent;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.directory-path button[aria-current] {
  color: var(--ink);
  opacity: 1;
  cursor: default;
}
.directory-path button:hover:not(:disabled) {
  color: var(--accent);
  text-decoration: underline;
}
.directory-entries {
  list-style: none;
  padding: 0;
  margin: 0;
}
.directory-entry {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 12px 10px;
  min-height: 48px;
  border: 1px solid transparent;
  border-radius: var(--tool-control-radius);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.directory-entry > span:first-of-type {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 16px;
}
.directory-entry:hover:not(:disabled) {
  background: var(--ui-surface-hover);
}
.directory-entry[aria-current] {
  border-color: var(--line);
  background: var(--accent-soft);
}
.directory-entry svg {
  color: var(--muted);
}
.directory-message,
.directory-error {
  margin: 18px 0;
  color: var(--muted);
  font-size: 15px;
  line-height: 1.6;
}
.directory-error {
  color: var(--ui-danger);
  overflow-wrap: anywhere;
}
.directory-error .button {
  margin-top: 12px;
}
</style>
