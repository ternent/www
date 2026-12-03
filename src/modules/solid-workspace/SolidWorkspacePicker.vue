<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from "vue";
import HelpTip from "@/components/HelpTip.vue";
import { createWorkspace, listWorkspaces, type SolidWorkspace } from "./workspace";

const props = defineProps<{
  pod: string;
  fetch: typeof fetch;
  preferredUrl: string;
  disabled: boolean;
}>();
const emit = defineEmits<{ select: [workspace: SolidWorkspace | null] }>();
const workspaces = shallowRef<SolidWorkspace[]>([]);
const selected = shallowRef<SolidWorkspace | null>(null);
const name = ref("");
const loading = ref(false);
const creating = ref(false);
const error = ref("");
let request = 0;
onScopeDispose(() => request++);

function select(workspace: SolidWorkspace | null) {
  selected.value = workspace;
  emit("select", workspace);
}
async function load() {
  const current = ++request;
  select(null);
  workspaces.value = [];
  error.value = "";
  loading.value = true;
  creating.value = false;
  try {
    const found = await listWorkspaces(props.pod, props.fetch);
    if (current !== request) return;
    workspaces.value = found;
    select(
      found.find((workspace) => workspace.url === props.preferredUrl) ??
        (found.length === 1 ? found[0]! : null),
    );
  } catch (cause) {
    if (current === request)
      error.value = cause instanceof Error ? cause.message : "Could not find workspaces.";
  } finally {
    if (current === request) loading.value = false;
  }
}
async function create() {
  if (creating.value || loading.value || props.disabled || !name.value.trim()) return;
  const current = ++request;
  creating.value = true;
  error.value = "";
  try {
    const workspace = await createWorkspace(props.pod, name.value, props.fetch);
    if (current !== request) return;
    if (!workspaces.value.some((item) => item.url === workspace.url))
      workspaces.value = [...workspaces.value, workspace];
    select(workspace);
    name.value = "";
  } catch (cause) {
    if (current === request)
      error.value = cause instanceof Error ? cause.message : "Could not create this workspace.";
  } finally {
    if (current === request) creating.value = false;
  }
}
watch(() => [props.pod, props.fetch], load, { immediate: true, flush: "sync" });
</script>

<template>
  <section
    class="solid-workspace-picker"
    aria-label="Solid workspace"
    :aria-busy="loading || creating"
  >
    <header>
      <div>
        <span class="eyebrow">Workspace</span>
        <h2>{{ selected?.name || "Your workspace" }}</h2>
      </div>
      <HelpTip label="About workspaces"
        >A named folder in your Pod for any Ternent documents. Its .ternent.json file stores the
        workspace format, version and name. Creating a workspace saves this setup immediately;
        document changes still use Push.</HelpTip
      >
    </header>
    <p v-if="loading" class="small muted" role="status">Finding workspaces…</p>
    <div v-if="error" class="workspace-error" role="alert">
      <p>{{ error }}</p>
      <button
        class="button quiet"
        type="button"
        :disabled="disabled || loading || creating"
        @click="load"
      >
        Retry workspaces
      </button>
    </div>
    <details v-if="!loading" :open="!selected">
      <summary>{{ selected ? "Change workspace" : "Set up workspace" }}</summary>
      <label v-if="workspaces.length" for="solid-workspace"
        >Open workspace<select
          id="solid-workspace"
          :value="selected?.url || ''"
          :disabled="disabled || creating"
          @change="
            select(
              workspaces.find((item) => item.url === ($event.target as HTMLSelectElement).value) ??
                null,
            )
          "
        >
          <option value="" disabled>Choose a workspace</option>
          <option v-for="workspace in workspaces" :key="workspace.url" :value="workspace.url">
            {{ workspace.name }}
          </option>
        </select></label
      >
      <form class="workspace-create" @submit.prevent="create">
        <label for="solid-workspace-name"
          >{{ workspaces.length ? "New workspace name" : "Workspace name"
          }}<input
            id="solid-workspace-name"
            v-model="name"
            placeholder="My workspace"
            maxlength="80"
            :disabled="disabled || creating"
            required
        /></label>
        <button class="button primary" :disabled="disabled || creating || !name.trim()">
          {{ creating ? "Creating…" : "Create workspace" }}
        </button>
      </form>
    </details>
  </section>
</template>

<style scoped>
.solid-workspace-picker {
  margin-bottom: 24px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
h2 {
  font-size: 21px;
  overflow-wrap: anywhere;
}
.eyebrow {
  font-size: 11px;
}
summary {
  margin-top: 12px;
  font-size: 14px;
  color: var(--muted);
  cursor: pointer;
}
label {
  display: block;
  margin-top: 16px;
  font-size: 14px;
  color: var(--muted);
}
.workspace-create {
  display: grid;
  gap: 12px;
}
.workspace-create .button {
  justify-self: start;
}
.workspace-error {
  margin-top: 16px;
  font-size: 14px;
  color: var(--ui-danger);
  overflow-wrap: anywhere;
}
.workspace-error .button {
  margin-top: 8px;
}
</style>
