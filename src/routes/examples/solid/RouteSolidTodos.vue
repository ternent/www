<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  triggerRef,
  watch,
} from "vue";
import { useRouter } from "vue-router";
import { restoreIdentity, type Identity } from "@ternent/identity";
import { createSolidAdapter } from "@ternent/adapter/solid";
import ToolPage from "@/components/ToolPage.vue";
import HelpTip from "@/components/HelpTip.vue";
import DemoIdentityDialog from "@/modules/demo-identity/components/DemoIdentityDialog.vue";
import { useDemoIdentityApi } from "@/modules/demo-identity";
import { TodoDocument } from "@/modules/solid-todos/document";
import type { Todo } from "@/modules/solid-todos/model";
import { useSolidConnection } from "@/modules/solid-todos/connection";
import { listName, listUrl } from "@/modules/solid-todos/location";
import { sendToInspector } from "@/modules/inspector/handoff";
import "@/modules/demo-identity/identity.css";
import "@/modules/solid-todos/todos.css";

const router = useRouter();
const identityApi = useDemoIdentityApi();
const activeIdentity = identityApi.activeIdentity;
const {
  session,
  connected,
  pods,
  discovering,
  discoveryError,
  discoverPods,
  restore,
  connect,
  disconnect,
} = useSolidConnection();
const issuer = ref("");
const url = ref("");
const selectedPod = ref("");
const filename = ref("todos.json");
const listAction = ref<"new" | "open">("new");
const picker = ref<HTMLDetailsElement | null>(null);
const newTodo = ref<HTMLInputElement | null>(null);
const document = shallowRef<TodoDocument | null>(null);
const busy = ref<string | null>("Restoring connection");
const notice = ref("");
const failed = ref(false);
const identityMode = ref<"create" | "recover" | "login">("login");
const identityBusy = ref(false);
const task = ref("");
const editing = ref<string | null>(null);
const editTitle = ref("");
const working = computed(() => Boolean(busy.value || identityBusy.value));
const hasDraft = computed(() => Boolean(task.value.trim() || editing.value));
const todos = computed(() => document.value?.state.todos ?? []);
const title = computed(() => (document.value ? listName(document.value.url) : "To-dos"));
const complete = computed(() => todos.value.filter((todo) => todo.done).length);
const storage = computed(() => {
  if (!connected.value || !session.value) throw new Error("Connect to Solid first.");
  return createSolidAdapter({ fetch: session.value.fetch });
});
const syncLabel = computed(() =>
  !document.value
    ? "Manual sync"
    : hasDraft.value
      ? "Finish your edit"
      : document.value.needsPull
        ? "Get latest before saving"
        : document.value.dirty
          ? "Not saved to Pod"
          : "Saved to your Pod",
);
watch(activeIdentity, () => document.value?.lock(), { flush: "sync" });
watch(pods, (locations) => {
  if (!locations.length && discovering.value) return;
  if (!locations.includes(selectedPod.value))
    selectedPod.value = locations.length === 1 ? locations[0]! : "";
});

function remember() {
  try {
    sessionStorage.setItem(
      "ternent/solid/location",
      JSON.stringify({
        issuer: issuer.value,
        url: url.value,
        pod: selectedPod.value,
        filename: filename.value,
      }),
    );
  } catch {
    /* Connection preferences are optional. */
  }
}
async function run(label: string, operation: () => Promise<void>) {
  if (working.value) return false;
  busy.value = label;
  failed.value = false;
  notice.value = "";
  try {
    await operation();
    return true;
  } catch (error) {
    failed.value = true;
    notice.value =
      typeof error === "object" && error !== null && "status" in error && error.status === 412
        ? "This list changed in your Pod. Get latest to compare it with your local edits."
        : error instanceof Error
          ? error.message
          : "The operation failed.";
    return false;
  } finally {
    busy.value = null;
    triggerRef(document);
  }
}
async function withIdentity<T>(operation: (identity: Identity) => Promise<T>): Promise<T> {
  const active = activeIdentity.value;
  if (!active) throw new Error("Unlock your identity first.");
  const identity = await restoreIdentity(JSON.stringify(active.identity));
  if (activeIdentity.value !== active) throw new Error("Your identity changed. Try again.");
  const result = await operation(identity);
  if (activeIdentity.value !== active) {
    document.value?.lock();
    if (result instanceof TodoDocument) result.lock();
  }
  return result;
}
function confirmReplacement() {
  return (
    (!document.value?.dirty && !hasDraft.value) ||
    window.confirm(
      "Replace your local list? Unpushed changes and unfinished edits will be lost. Cancel to finish your edits and download a copy first.",
    )
  );
}
async function openList(options: { create?: boolean; filename?: boolean } = {}) {
  if (!confirmReplacement()) return;
  const create = options.create === true;
  const opened = await run(create ? "Creating list" : "Opening list", async () => {
    const target = options.filename ? listUrl(selectedPod.value, filename.value) : url.value.trim();
    const next = await withIdentity((identity) =>
      create
        ? TodoDocument.create(target, identity)
        : TodoDocument.open(target, identity, storage.value),
    );
    document.value = next;
    task.value = "";
    editing.value = null;
    url.value = next.url;
    listAction.value = "open";
    remember();
    notice.value = create
      ? "Your list is ready. Add a to-do, then save it to your Pod."
      : "List opened and verified.";
  });
  if (opened) {
    if (picker.value) picker.value.open = false;
    await nextTick();
    newTodo.value?.focus();
  }
}
async function add() {
  if (!task.value.trim()) return;
  if (
    await run("Adding to-do", async () => {
      await withIdentity((identity) => document.value!.add(task.value, identity));
    })
  ) {
    task.value = "";
    await nextTick();
    newTodo.value?.focus();
  }
}
async function update(todo: Todo) {
  return run("Saving to-do", async () => {
    await withIdentity((identity) => document.value!.update(todo, identity));
  });
}
async function saveEdit(todo: Todo) {
  if (!editTitle.value.trim() || editTitle.value.trim() === todo.title) return;
  if (await update({ ...todo, title: editTitle.value.trim() })) editing.value = null;
}
async function remove(id: string) {
  await run("Removing to-do", async () => {
    await withIdentity((identity) => document.value!.remove(id, identity));
    if (editing.value === id) editing.value = null;
  });
}
async function push() {
  await run("Saving to Pod", async () => {
    await document.value!.push(storage.value);
    notice.value = document.value!.needsPull
      ? "Saved. Get latest before saving again."
      : "Committed changes saved to your Pod.";
  });
}
async function pull() {
  await run("Getting latest", async () => {
    await withIdentity((identity) => document.value!.pull(storage.value, identity));
    notice.value = document.value!.dirty
      ? "Pod checked. Your local changes are ready to push."
      : "Up to date with your Pod.";
  });
}
function download() {
  if (!document.value) return;
  const href = URL.createObjectURL(
    new Blob([new Uint8Array(document.value.export())], { type: "application/json" }),
  );
  const link = window.document.createElement("a");
  link.href = href;
  link.download = "todos.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
async function inspect() {
  if (!document.value) return;
  sendToInspector({ bytes: document.value.export(), name: "todos.json" });
  await router.push("/inspect");
}
function beforeUnload(event: BeforeUnloadEvent) {
  if (!document.value?.dirty && !hasDraft.value) return;
  event.preventDefault();
  event.returnValue = "";
}
onMounted(async () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem("ternent/solid/location") ?? "null");
    if (typeof saved?.issuer === "string") issuer.value = saved.issuer;
    if (typeof saved?.url === "string") {
      url.value = saved.url;
      if (saved.url) listAction.value = "open";
    }
    if (typeof saved?.pod === "string") selectedPod.value = saved.pod;
    if (typeof saved?.filename === "string") filename.value = saved.filename;
  } catch {
    /* Ignore unavailable or malformed connection preferences. */
  }
  identityMode.value = identityApi.identity.getStoredIdentitySummary() ? "login" : "create";
  window.addEventListener("beforeunload", beforeUnload);
  try {
    await restore();
  } catch (error) {
    failed.value = true;
    notice.value = error instanceof Error ? error.message : "Could not restore Solid sign-in.";
  } finally {
    busy.value = null;
  }
});
onBeforeUnmount(() => window.removeEventListener("beforeunload", beforeUnload));
</script>

<template>
  <ToolPage
    class="solid-todos-page"
    title="Your to-dos"
    description="A simple list. Saved in your Solid Pod."
  >
    <div class="document-workbench todos-workbench" :aria-busy="working">
      <header class="intro todos-connection">
        <div>
          <span class="eyebrow">Solid</span>
          <h2>{{ connected ? "Connected to Solid" : "Connect your storage" }}</h2>
        </div>
        <div v-if="connected" class="connection-account">
          <span class="connection-status">Connected</span>
          <HelpTip label="About your Solid account">Signed in as {{ session?.info.webId }}.</HelpTip
          ><button
            class="button subtle"
            :disabled="working"
            @click="run('Disconnecting', disconnect)"
          >
            Disconnect
          </button>
        </div>
        <HelpTip v-else label="About connecting to Solid"
          >Sign in with your Solid provider. Your Pod stores the document and controls who can
          access it. Connecting redirects away from this page.</HelpTip
        >
      </header>

      <section v-if="!connected" class="todos-setup" aria-label="Solid connection">
        <form
          class="todos-form"
          @submit.prevent="
            remember();
            run('Connecting to Solid', () => connect(issuer.trim()));
          "
        >
          <label for="solid-issuer"
            >Solid provider<input
              id="solid-issuer"
              v-model="issuer"
              type="url"
              list="solid-providers"
              placeholder="https://login.inrupt.com"
              :disabled="working"
              required
          /></label>
          <datalist id="solid-providers">
            <option value="https://login.inrupt.com">Inrupt</option>
          </datalist>
          <button class="button primary" :disabled="working || !issuer.trim()">
            {{ busy === "Connecting to Solid" ? "Connecting…" : "Connect Solid" }}
          </button>
        </form>
      </section>

      <section
        v-if="connected && !activeIdentity"
        class="todos-setup"
        aria-label="Signing identity"
      >
        <nav class="todos-identity-nav" aria-label="Identity options" :inert="identityBusy">
          <button
            v-for="[mode, label] in [
              ['login', 'Unlock'],
              ['create', 'Create'],
              ['recover', 'Recover'],
            ] as const"
            :key="mode"
            type="button"
            class="button quiet"
            :aria-pressed="identityMode === mode"
            @click="identityMode = mode"
          >
            {{ label }}
          </button>
        </nav>
        <DemoIdentityDialog :route-mode="identityMode" @busy="identityBusy = $event" />
      </section>

      <details
        v-if="connected && activeIdentity"
        ref="picker"
        class="todos-location"
        aria-label="Choose a list"
        :open="!document"
      >
        <summary>{{ document ? "Switch list" : "Your lists" }}</summary>
        <div class="list-actions" role="group" aria-label="List action">
          <button
            type="button"
            class="button quiet"
            :disabled="working"
            :aria-pressed="listAction === 'new'"
            @click="listAction = 'new'"
          >
            New</button
          ><button
            type="button"
            class="button quiet"
            :disabled="working"
            :aria-pressed="listAction === 'open'"
            @click="listAction = 'open'"
          >
            Open
          </button>
        </div>
        <form
          class="todos-form"
          @submit.prevent="openList({ create: listAction === 'new', filename: true })"
          :aria-busy="discovering"
        >
          <label v-if="pods.length > 1" for="solid-pod"
            >Pod<select id="solid-pod" v-model="selectedPod" :disabled="working || discovering">
              <option value="" disabled>Choose a Pod</option>
              <option v-for="pod in pods" :key="pod" :value="pod">{{ pod }}</option>
            </select></label
          >
          <label for="solid-filename"
            >List name
            <HelpTip label="About saving a new list"
              >Saved as a JSON file in your Pod. Creating a list starts locally; Save to Pod writes
              the file.
              <span v-if="selectedPod" class="pod-location">{{ selectedPod }}</span></HelpTip
            ><input
              id="solid-filename"
              v-model="filename"
              placeholder="Weekend plans"
              :disabled="working || discovering"
              required
          /></label>
          <button
            class="button primary"
            :disabled="working || discovering || !selectedPod || !filename.trim()"
          >
            {{
              listAction === "new"
                ? busy === "Creating list"
                  ? "Creating…"
                  : "Create list"
                : busy === "Opening list"
                  ? "Opening…"
                  : "Open list"
            }}
          </button>
        </form>
        <p v-if="discovering" class="small muted todos-storage" role="status">Finding your Pod…</p>
        <div
          v-else-if="discoveryError || !pods.length"
          class="todos-storage"
          :role="discoveryError ? 'alert' : 'status'"
        >
          <p>
            {{
              discoveryError
                ? `Couldn’t discover your storage: ${discoveryError}`
                : "No Pod storage was found. You can still open a list by URL."
            }}
          </p>
          <button class="button quiet" :disabled="working" @click="discoverPods">
            Retry discovery
          </button>
        </div>
        <details
          v-if="listAction === 'open' || discoveryError || (!discovering && !pods.length)"
          class="todos-open"
        >
          <summary>Have a list link?</summary>
          <form class="todos-form" aria-label="Open document by URL" @submit.prevent="openList()">
            <label for="solid-document"
              >Document URL
              <HelpTip label="About the document location"
                >Open an existing or shared list by its full file URL. This also works when your
                profile does not advertise a Pod. Sharing stays with Solid.</HelpTip
              ><input
                id="solid-document"
                v-model="url"
                type="url"
                placeholder="https://your-pod.example/documents/todos.json"
                :disabled="working"
                required
            /></label>
            <button class="button" :disabled="working || !url.trim()">
              {{ busy === "Opening list" ? "Opening…" : "Open list" }}
            </button>
          </form>
        </details>
      </details>

      <section v-if="document" class="todos-list" aria-label="To-do list">
        <div class="section-heading">
          <div>
            <h2>{{ title }}</h2>
            <p class="small muted">{{ complete }} of {{ todos.length }} complete</p>
          </div>
          <HelpTip label="About saving your list"
            >Edits stay in this tab until you save to your Pod. Get latest checks for changes from
            elsewhere.<span class="todo-location">{{ document.url }}</span></HelpTip
          >
        </div>
        <p v-if="!activeIdentity" class="todos-lock">Unlock your identity to edit this list.</p>
        <form class="todos-form todos-add" @submit.prevent="add">
          <label class="sr-only" for="new-todo">New to-do</label
          ><input
            id="new-todo"
            ref="newTodo"
            v-model="task"
            placeholder="What needs doing?"
            maxlength="240"
            :disabled="working || !activeIdentity"
          /><button class="button primary" :disabled="working || !activeIdentity || !task.trim()">
            Add to-do
          </button>
        </form>
        <ul v-if="todos.length" class="todo-items">
          <li v-for="todo in todos" :key="todo.id" :class="{ done: todo.done }">
            <label class="todo-check"
              ><input
                type="checkbox"
                :checked="todo.done"
                :aria-label="`Mark ${todo.title} ${todo.done ? 'incomplete' : 'complete'}`"
                :disabled="working || !activeIdentity || editing === todo.id"
                @change="update({ ...todo, done: !todo.done })"
            /></label>
            <form v-if="editing === todo.id" class="todo-edit" @submit.prevent="saveEdit(todo)">
              <label class="sr-only" :for="`edit-${todo.id}`">Edit to-do</label
              ><input
                :id="`edit-${todo.id}`"
                v-model="editTitle"
                maxlength="240"
                :disabled="working || !activeIdentity"
              /><button
                class="button"
                :disabled="
                  working || !activeIdentity || !editTitle.trim() || editTitle.trim() === todo.title
                "
              >
                Save</button
              ><button
                type="button"
                class="button quiet"
                :disabled="working"
                @click="editing = null"
              >
                Cancel
              </button>
            </form>
            <template v-else
              ><span class="todo-title">{{ todo.title }}</span
              ><button
                class="button quiet"
                :aria-label="`Edit ${todo.title}`"
                :disabled="working || !activeIdentity"
                @click="
                  editing = todo.id;
                  editTitle = todo.title;
                "
              >
                Edit</button
              ><button
                class="button quiet"
                :aria-label="`Remove ${todo.title}`"
                :disabled="working || !activeIdentity"
                @click="remove(todo.id)"
              >
                Remove
              </button></template
            >
          </li>
        </ul>
        <div v-else class="todos-empty">
          <span aria-hidden="true">✓</span>
          <h3>What’s first?</h3>
          <p class="muted">Add your first to-do.</p>
        </div>
      </section>

      <div
        v-if="notice || busy"
        class="todos-notice"
        :class="{ failed }"
        :role="failed ? 'alert' : 'status'"
      >
        {{ busy ? `${busy}…` : notice
        }}<template v-if="document?.conflict"
          ><div class="todos-actions">
            <button class="button" @click="download">Download local copy</button
            ><button
              class="button"
              :disabled="working"
              @click="
                url = document!.url;
                openList();
              "
            >
              Load Pod copy
            </button>
          </div></template
        >
      </div>
      <footer class="todos-sync">
        <span>{{ syncLabel }}</span>
        <div v-if="document" class="todos-actions">
          <button class="button quiet" :disabled="working" @click="download">Download</button
          ><button class="button quiet" :disabled="working" @click="inspect">Inspect</button
          ><button
            class="button"
            :disabled="working || !connected || !activeIdentity || hasDraft"
            @click="pull"
          >
            {{ busy === "Getting latest" ? "Checking…" : "Get latest" }}</button
          ><button
            class="button primary"
            :disabled="
              working || !connected || !activeIdentity || !document.dirty || document.needsPull
            "
            @click="push"
          >
            {{ busy === "Saving to Pod" ? "Saving…" : "Save to Pod" }}
          </button>
        </div>
      </footer>
    </div>
  </ToolPage>
</template>
