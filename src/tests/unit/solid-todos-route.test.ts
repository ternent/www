const cryptoReady = vi.hoisted(async () => {
  const { webcrypto } = await import("node:crypto");
  const { Buffer } = await import("node:buffer");
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer.prototype).constructor);
  vi.stubGlobal("crypto", webcrypto);
});
import { nextTick, shallowRef, type ShallowRef } from "vue";
import { EventEmitter } from "node:events";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { createIdentity, type Identity } from "@ternent/identity";
import { createSolidAdapter } from "@ternent/concord/adapters/solid";
import { getPodUrlAll } from "@inrupt/solid-client";
import App from "@/App.vue";
import { routes } from "@/routes";
import { useDemoIdentityApi, type DemoIdentityApi } from "@/modules/demo-identity";
import type { ActiveIdentity } from "@/modules/demo-identity/runtime";
import { TodoDocument } from "@/modules/solid-todos/document";
import { createSolidPod } from "../fixtures/solid-pod";
import { workspaceUrl } from "@/modules/solid-workspace/workspace";

vi.mock("@/modules/demo-identity", () => ({ useDemoIdentityApi: vi.fn() }));
vi.mock("@inrupt/solid-client-authn-browser", () => ({ getDefaultSession: () => session }));
vi.mock("@inrupt/solid-client", async (original) => ({
  ...(await original<typeof import("@inrupt/solid-client")>()),
  getPodUrlAll: vi.fn(),
}));
let identity: Identity;
let active: ActiveIdentity;
let activeIdentity: ShallowRef<ActiveIdentity | null>;
let api: DemoIdentityApi;
let pod: ReturnType<typeof createSolidPod>;
let session: {
  info: { isLoggedIn: boolean; webId: string };
  events: EventEmitter;
  fetch: typeof fetch;
  handleIncomingRedirect: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
};
const cleanups: (() => void)[] = [];
const root = "https://pod.example/documents/concord/personal/";
const url = `${root}todos.json`;
function seedWorkspace(podRoot: string) {
  pod.set(
    `${workspaceUrl(podRoot, "Personal")}.concord.json`,
    new TextEncoder().encode(
      JSON.stringify({ format: "concord-workspace", version: 1, name: "Personal" }),
    ),
  );
}
beforeAll(async () => {
  await cryptoReady;
  identity = await createIdentity();
  active = {
    identityId: identity.publicIdentity.id,
    label: "Your identity",
    identity: JSON.parse(identity.export()),
  };
});
beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(getPodUrlAll).mockReset().mockResolvedValue(["https://pod.example/documents/"]);
  pod = createSolidPod();
  seedWorkspace("https://pod.example/documents/");
  session = {
    info: { isLoggedIn: true, webId: "https://pod.example/profile/card#me" },
    events: new EventEmitter(),
    fetch: pod.fetch,
    handleIncomingRedirect: vi.fn(async () => undefined),
    login: vi.fn(async () => undefined),
    logout: vi.fn(async () => {
      session.info.isLoggedIn = false;
    }),
  };
  activeIdentity = shallowRef<ActiveIdentity | null>(active);
  const unavailable = vi.fn(async () => {
    throw new Error("Not used in this test");
  });
  api = {
    status: shallowRef("ready"),
    activeIdentity,
    lastError: shallowRef(null),
    identity: {
      activeIdentity,
      getStoredIdentitySummary: vi.fn(() => ({
        identityId: active.identityId,
        label: active.label,
        publicKey: active.identity.publicKey,
        createdAt: active.identity.createdAt,
        mfaEnabled: true,
      })),
      createOnboardingDraft: unavailable,
      completeOnboarding: unavailable,
      recoverFromMnemonic: unavailable,
      unlockWithPassword: vi.fn(async () => {
        activeIdentity.value = active;
        return active;
      }),
      lock: vi.fn(async () => {
        activeIdentity.value = null;
      }),
    },
  };
  vi.mocked(useDemoIdentityApi).mockReturnValue(api);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal(
    "confirm",
    vi.fn(() => false),
  );
});
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));
afterAll(() => vi.unstubAllGlobals());
function button(wrapper: VueWrapper, label: string) {
  const found = wrapper.findAll("button").find((element) => element.text() === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
async function open(waitForDiscovery = true) {
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push("/examples/solid");
  await router.isReady();
  const host = document.createElement("div");
  document.body.append(host);
  const wrapper = mount(App, {
    attachTo: host,
    global: { plugins: [router], stubs: { ThemeModeToggle: true } },
  });
  cleanups.push(() => {
    wrapper.unmount();
    host.remove();
  });
  await vi.waitFor(() =>
    expect(wrapper.get(".todos-workbench").attributes("aria-busy")).toBe("false"),
  );
  if (waitForDiscovery && wrapper.find(".todos-location > form").exists()) {
    await vi.waitFor(() =>
      expect(wrapper.get(".todos-location > form").attributes("aria-busy")).toBe("false"),
    );
  }
  if (waitForDiscovery && wrapper.find(".solid-directory").exists()) {
    await vi.waitFor(() =>
      expect(wrapper.get(".solid-directory").attributes("aria-busy")).toBe("false"),
    );
  }
  if (waitForDiscovery && wrapper.find('[aria-label="Solid workspace"]').exists()) {
    await vi.waitFor(() =>
      expect(wrapper.get('[aria-label="Solid workspace"]').attributes("aria-busy")).toBe("false"),
    );
    await flushPromises();
  }
  return { wrapper, router };
}
async function idle(wrapper: VueWrapper) {
  await vi.waitFor(() =>
    expect(wrapper.get(".todos-workbench").attributes("aria-busy")).toBe("false"),
  );
  await flushPromises();
}
async function newList(wrapper: VueWrapper) {
  await wrapper.get("#solid-filename").setValue("todos.json");
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
}
async function add(wrapper: VueWrapper, title: string) {
  await wrapper.get("#new-todo").setValue(title);
  await wrapper.get(".todos-add").trigger("submit");
  await idle(wrapper);
}

test("clicking a listed file opens it even when the new filename is empty", async () => {
  const saved = await TodoDocument.create(url, identity);
  await saved.add("Open this saved list", identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  const { wrapper } = await open();
  expect(
    pod.requests.filter((request) => request.method === "GET" && request.url === url),
  ).toHaveLength(0);
  await wrapper.get("#solid-filename").setValue("");
  expect(button(wrapper, "New list").attributes("disabled")).toBeDefined();
  expect(wrapper.get('[aria-label="Open todos.json"]').attributes("disabled")).toBeUndefined();
  await wrapper.get('[aria-label="Open todos.json"]').trigger("click");
  await vi.waitFor(() => expect(wrapper.get(".todo-title").text()).toBe("Open this saved list"));
  expect(pod.requests).toContainEqual({ method: "GET", url });
});

test("first use asks for a workspace and saves new documents only inside it", async () => {
  pod = createSolidPod({ strictFolders: true });
  pod.addFolder("https://pod.example/documents/");
  pod.set("https://pod.example/documents/old.json", new TextEncoder().encode("untouched"));
  session.fetch = pod.fetch;
  sessionStorage.setItem(
    "ternent/solid/location",
    JSON.stringify({
      pod: "https://pod.example/documents/",
      folder: "https://pod.example/documents/",
    }),
  );
  const { wrapper } = await open();
  expect(wrapper.find(".solid-directory").exists()).toBe(false);
  expect(button(wrapper, "Create workspace").attributes("disabled")).toBeDefined();
  expect(button(wrapper, "New list").attributes("disabled")).toBeDefined();
  expect(pod.requests.every((request) => request.method === "GET")).toBe(true);
  await wrapper.get("#solid-workspace-name").setValue("Weekend plans");
  await wrapper.get(".workspace-create").trigger("submit");
  await vi.waitFor(() => expect(wrapper.find(".solid-directory").exists()).toBe(true));
  await vi.waitFor(() =>
    expect(wrapper.get(".solid-directory").attributes("aria-busy")).toBe("false"),
  );
  const workspace = "https://pod.example/documents/concord/weekend-plans/";
  expect(wrapper.get('[aria-label="Folder path"]').text()).toBe("Weekend plans");
  expect(wrapper.find('[aria-label="Open old.json"]').exists()).toBe(false);
  expect(wrapper.find('[aria-label="Open .concord.json"]').exists()).toBe(false);
  expect(wrapper.get(".directory-message").text()).toBe("This folder is empty.");
  const setupWrites = pod.requests.filter((request) => request.method === "PUT").length;
  expect(setupWrites).toBe(3);
  await newList(wrapper);
  await add(wrapper, "Inside the workspace");
  expect(wrapper.get(".todo-location").text()).toBe(`${workspace}todos.json`);
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(setupWrites);
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  expect(pod.get(`${workspace}todos.json`)).toBeDefined();
  expect(new TextDecoder().decode(pod.get("https://pod.example/documents/old.json")!.bytes)).toBe(
    "untouched",
  );
});

test("workspace metadata is reserved while older files remain reachable by URL", async () => {
  const legacyUrl = "https://pod.example/documents/legacy.json";
  const saved = await TodoDocument.create(legacyUrl, identity);
  await saved.add("Older list", identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  const { wrapper } = await open();
  await wrapper.get("#solid-filename").setValue(".concord.json");
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todos-notice").text()).toContain("reserved");
  expect(wrapper.find('[aria-label="To-do list"]').exists()).toBe(false);
  await wrapper.get("#solid-document").setValue(legacyUrl);
  await wrapper.get('form[aria-label="Open document by URL"]').trigger("submit");
  await idle(wrapper);
  expect(wrapper.get(".todo-title").text()).toBe("Older list");
  expect(wrapper.get(".todo-location").text()).toBe(legacyUrl);
  expect(wrapper.get('[aria-label="Folder path"]').text()).toBe("Personal");
});

test("a remembered Ternent workspace reopens in place with its marker hidden", async () => {
  pod = createSolidPod({ strictFolders: true });
  session.fetch = pod.fetch;
  const existingRoot = "https://pod.example/documents/ternent/existing/";
  pod.set(
    `${existingRoot}.ternent.json`,
    new TextEncoder().encode(
      JSON.stringify({ format: "ternent-workspace", version: 1, name: "Existing" }),
    ),
  );
  const saved = await TodoDocument.create(`${existingRoot}todos.json`, identity);
  await saved.add("Keep the existing workspace", identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  sessionStorage.setItem(
    "ternent/solid/location",
    JSON.stringify({
      pod: "https://pod.example/documents/",
      workspace: existingRoot,
      folder: existingRoot,
    }),
  );
  const { wrapper } = await open();
  expect(wrapper.get('[aria-label="Folder path"]').text()).toBe("Existing");
  expect(wrapper.find('[aria-label="Open .ternent.json"]').exists()).toBe(false);
  await wrapper.get('[aria-label="Open todos.json"]').trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-title").text()).toBe("Keep the existing workspace");
  expect(wrapper.get(".todo-location").text()).toBe(`${existingRoot}todos.json`);
  expect(pod.get(`${existingRoot}.concord.json`)).toBeUndefined();
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(1);
});

test("choosing another workspace preserves the open document and unfinished edit", async () => {
  const work = workspaceUrl("https://pod.example/documents/", "Work");
  pod.set(
    `${work}.concord.json`,
    new TextEncoder().encode(
      JSON.stringify({ format: "concord-workspace", version: 1, name: "Work" }),
    ),
  );
  sessionStorage.setItem("ternent/solid/location", JSON.stringify({ workspace: root }));
  const { wrapper } = await open();
  await newList(wrapper);
  await add(wrapper, "Keep the current list");
  await wrapper.get("#new-todo").setValue("Unfinished");
  await wrapper.get("#solid-workspace").setValue(work);
  expect(wrapper.get(".todo-title").text()).toBe("Keep the current list");
  expect(wrapper.get<HTMLInputElement>("#new-todo").element.value).toBe("Unfinished");
  expect(wrapper.get(".todo-location").text()).toBe(url);
  expect(wrapper.get('[aria-label="Folder path"]').text()).toBe("Work");
  expect(JSON.parse(sessionStorage.getItem("ternent/solid/location")!).workspace).toBe(work);
});

test("clicking Open list in the URL form opens its supplied document", async () => {
  const target = "https://pod.example/shared/team.json";
  const saved = await TodoDocument.create(target, identity);
  await saved.add("Open a shared list", identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  const { wrapper } = await open();
  wrapper.get<HTMLDetailsElement>(".todos-open").element.open = true;
  await wrapper.get("#solid-document").setValue(target);
  await wrapper.get('form[aria-label="Open document by URL"] > button').trigger("click");
  await vi.waitFor(() => expect(wrapper.get(".todo-title").text()).toBe("Open a shared list"));
  expect(pod.requests).toContainEqual({ method: "GET", url: target });
});

test("Solid sign-in uses the chosen provider and this route, and reports a failed connection", async () => {
  session.info.isLoggedIn = false;
  const { wrapper } = await open();
  expect(button(wrapper, "Connect Solid").attributes("disabled")).toBeDefined();
  expect(wrapper.get("#solid-providers option").attributes("value")).toBe(
    "https://login.inrupt.com",
  );
  expect(wrapper.find("#solid-document").exists()).toBe(false);
  await wrapper.get("#solid-issuer").setValue("https://issuer.example");
  session.login.mockRejectedValueOnce(new Error("Provider unavailable"));
  await wrapper.get('[aria-label="Solid connection"] form').trigger("submit");
  await idle(wrapper);
  expect(session.login).toHaveBeenCalledWith({
    oidcIssuer: "https://issuer.example",
    redirectUrl: `${window.location.origin}/examples/solid`,
    clientName: "ternent.dev to-dos",
  });
  expect(wrapper.get('[role="alert"]').text()).toContain("Provider unavailable");
  expect(wrapper.get<HTMLInputElement>("#solid-issuer").element.value).toBe(
    "https://issuer.example",
  );
});

test("the existing password and authenticator flow unlocks the real signing identity", async () => {
  const saved = await TodoDocument.create(url, identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  await api.identity.lock();
  const { wrapper } = await open();
  await wrapper.get("#identity-unlock-password").setValue("my-password");
  await wrapper.get("#identity-unlock-totp").setValue("123456");
  await wrapper.get(".identity-form").trigger("submit");
  await flushPromises();
  expect(api.identity.unlockWithPassword).toHaveBeenCalledWith({
    password: "my-password",
    totpCode: "123456",
  });
  expect(wrapper.find("#solid-filename").exists()).toBe(true);
  expect(button(wrapper, "New list").attributes("disabled")).toBeUndefined();
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Open todos.json"]').attributes("disabled")).toBeUndefined(),
  );
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(1);
});

test("first-load controls enable when identity activation precedes unlock completion", async () => {
  const saved = await TodoDocument.create(url, identity);
  await saved.push(createSolidAdapter({ fetch: pod.fetch }));
  await api.identity.lock();
  vi.mocked(api.identity.unlockWithPassword).mockImplementation(async () => {
    await nextTick();
    activeIdentity.value = active;
    await nextTick();
    return active;
  });
  const { wrapper } = await open();
  await wrapper.get("#identity-unlock-password").setValue("my-password");
  await wrapper.get("#identity-unlock-totp").setValue("123456");
  await wrapper.get(".identity-form").trigger("submit");
  await vi.waitFor(() =>
    expect(wrapper.find('[aria-label="Open todos.json"]').exists()).toBe(true),
  );
  await vi.waitFor(() =>
    expect(button(wrapper, "Disconnect").attributes("disabled")).toBeUndefined(),
  );
  expect(wrapper.get('[aria-label="Open todos.json"]').attributes("disabled")).toBeUndefined();
  await wrapper.get('[aria-label="Open todos.json"]').trigger("click");
  await idle(wrapper);
  expect(wrapper.find('[aria-label="To-do list"]').exists()).toBe(true);
});

test("CRUD stays local until Push and unfinished work survives in-app navigation", async () => {
  const { wrapper, router } = await open();
  await newList(wrapper);
  expect(wrapper.get(".todos-empty").text()).toContain("Add your first");
  expect(button(wrapper, "Add to-do").attributes("disabled")).toBeDefined();
  await add(wrapper, "Ship a small example");
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(0);
  expect(wrapper.get(".todo-title").text()).toBe("Ship a small example");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(1);
  expect(wrapper.get(".todos-sync").text()).toContain("Saved to your Pod");
  await wrapper.get("#new-todo").setValue("Unfinished draft");
  expect(wrapper.get(".todos-sync").text()).toContain("Finish your edit");
  expect(button(wrapper, "Pull").attributes("disabled")).toBeDefined();
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  await router.push("/");
  await flushPromises();
  await router.push("/examples/solid");
  await flushPromises();
  expect(wrapper.get<HTMLInputElement>("#new-todo").element.value).toBe("Unfinished draft");
  expect(wrapper.get(".todo-title").text()).toBe("Ship a small example");
  const preferences = sessionStorage.getItem("ternent/solid/location")!;
  expect(preferences).toContain(url);
  expect(preferences).not.toContain("Unfinished draft");
  expect(preferences).not.toContain(active.identity.material.seed);
});

test("blank and unchanged edits are disabled and failed saves preserve the list", async () => {
  const { wrapper } = await open();
  await newList(wrapper);
  await add(wrapper, "Keep me");
  await button(wrapper, "Edit").trigger("click");
  expect(button(wrapper, "Save").attributes("disabled")).toBeDefined();
  await wrapper.get(".todo-edit input").setValue("   ");
  expect(button(wrapper, "Save").attributes("disabled")).toBeDefined();
  await wrapper.get(".todo-edit").trigger("submit");
  expect(wrapper.find(".todo-edit").exists()).toBe(true);
  await button(wrapper, "Cancel").trigger("click");
  pod.failNextWrite();
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  expect(wrapper.get('[role="alert"]').text()).toContain("Network interrupted");
  expect(wrapper.get(".todo-title").text()).toBe("Keep me");
  expect(button(wrapper, "Push").attributes("disabled")).toBeDefined();
  expect(button(wrapper, "Pull").attributes("disabled")).toBeUndefined();
});

test("divergence preserves local work until replacing it is explicitly confirmed", async () => {
  const { wrapper } = await open();
  await newList(wrapper);
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  const storage = createSolidAdapter({ fetch: pod.fetch });
  const remote = await TodoDocument.open(url, identity, storage);
  await remote.add("Their change", identity);
  await remote.push(storage);
  await add(wrapper, "My change");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  await button(wrapper, "Pull").trigger("click");
  await idle(wrapper);
  expect(wrapper.get('[role="alert"]').text()).toContain("different history");
  expect(wrapper.get(".todo-title").text()).toBe("My change");
  await button(wrapper, "Load Pod copy").trigger("click");
  await flushPromises();
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("Unpushed changes"));
  expect(wrapper.get(".todo-title").text()).toBe("My change");
  vi.mocked(window.confirm).mockReturnValue(true);
  await button(wrapper, "Load Pod copy").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-title").text()).toBe("Their change");
  expect(wrapper.get(".todos-sync").text()).toContain("Saved to your Pod");
});

test("a failed file open retains the accepted document and locking disables signing", async () => {
  const { wrapper } = await open();
  await newList(wrapper);
  await add(wrapper, "Accepted list");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  const badUrl = "https://pod.example/documents/bad.json";
  pod.set(badUrl, new TextEncoder().encode("not a document"));
  await wrapper.get("#solid-document").setValue(badUrl);
  await wrapper.get('form[aria-label="Open document by URL"]').trigger("submit");
  await idle(wrapper);
  expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  expect(wrapper.get(".todo-title").text()).toBe("Accepted list");
  expect(wrapper.get(".todo-location").text()).toBe(url);
  await api.identity.lock();
  await flushPromises();
  expect(button(wrapper, "Add to-do").attributes("disabled")).toBeDefined();
  expect(button(wrapper, "Push").attributes("disabled")).toBeDefined();
  expect(wrapper.get(".todo-title").text()).toBe("Accepted list");
});

test("session expiration disables remote writes and keeps local work available", async () => {
  const { wrapper } = await open();
  await newList(wrapper);
  await add(wrapper, "Keep offline");
  session.info.isLoggedIn = false;
  session.events.emit("sessionExpired");
  await flushPromises();
  expect(wrapper.find("#solid-issuer").exists()).toBe(true);
  expect(button(wrapper, "Push").attributes("disabled")).toBeDefined();
  expect(wrapper.get(".todo-title").text()).toBe("Keep offline");
});

test("one advertised Pod needs only a filename to create and push a list", async () => {
  const { wrapper } = await open();
  expect(getPodUrlAll).toHaveBeenCalledWith(session.info.webId, { fetch: session.fetch });
  expect(wrapper.find("#solid-pod").exists()).toBe(false);
  await wrapper.get("#solid-filename").setValue("Shopping list");
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  const target = "https://pod.example/documents/concord/personal/Shopping%20list.json";
  expect(wrapper.get(".todo-location").text()).toBe(target);
  expect(pod.requests.filter((request) => request.method === "PUT")).toHaveLength(0);
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  expect(pod.get(target)).toBeDefined();
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Open Shopping list.json"]').attributes("aria-current")).toBe(
      "true",
    ),
  );
});

test("folders can be browsed and a new list is saved in the selected folder", async () => {
  pod.addFolder("https://pod.example/documents/concord/personal/Plans/");
  const { wrapper } = await open();
  await wrapper.get('[aria-label="Open folder Plans"]').trigger("click");
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Folder path"]').text()).toContain("Plans"),
  );
  await wrapper.get("#solid-filename").setValue("Friday");
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-location").text()).toBe(
    "https://pod.example/documents/concord/personal/Plans/Friday.json",
  );
  await add(wrapper, "Save in this folder");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Open Friday.json"]').attributes("disabled")).toBeUndefined(),
  );
  expect(pod.get("https://pod.example/documents/concord/personal/Plans/Friday.json")).toBeDefined();
  expect(JSON.parse(sessionStorage.getItem("ternent/solid/location")!).folder).toBe(
    "https://pod.example/documents/concord/personal/Plans/",
  );
  cleanups.pop()!();
  const { wrapper: revisited } = await open();
  await revisited.get('[aria-label="Open Friday.json"]').trigger("click");
  await idle(revisited);
  expect(revisited.get(".todo-title").text()).toBe("Save in this folder");
  await revisited.get('[aria-label="Folder path"] button').trigger("click");
  await vi.waitFor(() =>
    expect(revisited.find('[aria-label="Open folder Plans"]').exists()).toBe(true),
  );
});

test("clicking an unsupported listed file preserves the current list", async () => {
  pod.set(
    "https://pod.example/documents/concord/personal/photo.png",
    new TextEncoder().encode("not a signed document"),
  );
  const { wrapper } = await open();
  await newList(wrapper);
  await add(wrapper, "Keep the accepted list");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Open photo.png"]').attributes("disabled")).toBeUndefined(),
  );
  await wrapper.get('[aria-label="Open photo.png"]').trigger("click");
  await idle(wrapper);
  expect(wrapper.find(".todos-notice[role='alert']").exists()).toBe(true);
  expect(wrapper.get(".todo-title").text()).toBe("Keep the accepted list");
});

test("direct list controls and the active file location stay visible after opening a list", async () => {
  const { wrapper } = await open();
  await newList(wrapper);
  expect(wrapper.get(".todos-list h2").text()).toBe("todos");
  expect(button(wrapper, "New list").isVisible()).toBe(true);
  expect(wrapper.get(".todo-location").isVisible()).toBe(true);
  expect(button(wrapper, "Push").attributes("disabled")).toBeUndefined();
  expect(wrapper.get(".todos-sync").text()).toContain("Not saved to Pod");
  await button(wrapper, "Push").trigger("click");
  await idle(wrapper);
  await wrapper.get("#solid-filename").setValue("Second list");
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todos-list h2").text()).toBe("Second list");
  expect(button(wrapper, "New list").isVisible()).toBe(true);
});

test("multiple advertised Pods require a choice and use its workspace", async () => {
  seedWorkspace("https://pod.example/second/");
  vi.mocked(getPodUrlAll).mockResolvedValue([
    "https://pod.example/first/",
    "https://pod.example/second/",
  ]);
  const { wrapper } = await open();
  expect(button(wrapper, "New list").attributes("disabled")).toBeDefined();
  await wrapper.get("#solid-pod").setValue("https://pod.example/second/");
  await vi.waitFor(() =>
    expect(button(wrapper, "New list").attributes("disabled")).toBeUndefined(),
  );
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-location").text()).toBe(
    "https://pod.example/second/concord/personal/todos.json",
  );
});

test("a fresh visit restores the chosen Pod and workspace and opens its saved list", async () => {
  seedWorkspace("https://pod.example/second/");
  vi.mocked(getPodUrlAll).mockResolvedValue([
    "https://pod.example/first/",
    "https://pod.example/second/",
  ]);
  const first = await open();
  await first.wrapper.get("#solid-pod").setValue("https://pod.example/second/");
  await vi.waitFor(() =>
    expect(button(first.wrapper, "New list").attributes("disabled")).toBeUndefined(),
  );
  await first.wrapper.get("#solid-filename").setValue("Errands");
  await button(first.wrapper, "New list").trigger("click");
  await idle(first.wrapper);
  await add(first.wrapper, "Find me after refresh");
  await button(first.wrapper, "Push").trigger("click");
  await idle(first.wrapper);
  cleanups.pop()!();
  const { wrapper } = await open();
  expect(wrapper.get<HTMLSelectElement>("#solid-pod").element.value).toBe(
    "https://pod.example/second/",
  );
  expect(wrapper.get<HTMLInputElement>("#solid-filename").element.value).toBe("Errands");
  await wrapper.get('[aria-label="Open Errands.json"]').trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-title").text()).toBe("Find me after refresh");
  expect(wrapper.get(".todo-location").text()).toBe(
    "https://pod.example/second/concord/personal/Errands.json",
  );
});

test("discovery failures can retry without losing the filename", async () => {
  vi.mocked(getPodUrlAll).mockRejectedValueOnce(new Error("Profile unavailable"));
  const { wrapper } = await open();
  expect(wrapper.get('[role="alert"]').text()).toContain("Profile unavailable");
  expect(button(wrapper, "New list").attributes("disabled")).toBeDefined();
  await wrapper.get("#solid-filename").setValue("My list");
  await button(wrapper, "Retry discovery").trigger("click");
  await vi.waitFor(() =>
    expect(button(wrapper, "New list").attributes("disabled")).toBeUndefined(),
  );
  expect(wrapper.get<HTMLInputElement>("#solid-filename").element.value).toBe("My list");
  expect(getPodUrlAll).toHaveBeenCalledTimes(2);
});

test("a profile without storage can still open a shared file by URL", async () => {
  vi.mocked(getPodUrlAll).mockResolvedValue([]);
  const existing = await TodoDocument.create(url, identity);
  await existing.add("A shared list", identity);
  await existing.push(createSolidAdapter({ fetch: pod.fetch }));
  const { wrapper } = await open();
  expect(wrapper.get(".todos-storage").text()).toContain("No Pod storage was found");
  expect(button(wrapper, "New list").attributes("disabled")).toBeDefined();
  await wrapper.get("#solid-document").setValue(url);
  await wrapper.get('form[aria-label="Open document by URL"]').trigger("submit");
  await idle(wrapper);
  expect(wrapper.get(".todo-title").text()).toBe("A shared list");
});

test("a stale discovery response cannot select storage from a previous login", async () => {
  seedWorkspace("https://pod.example/new-account/");
  let finish!: (pods: string[]) => void;
  vi.mocked(getPodUrlAll)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(["https://pod.example/new-account/"]);
  const { wrapper } = await open(false);
  await vi.waitFor(() => expect(getPodUrlAll).toHaveBeenCalledTimes(1));
  expect(wrapper.get(".todos-storage").text()).toContain("Finding your Pod");
  session.info.webId = "https://pod.example/profile/another#me";
  session.events.emit("sessionRestore");
  await vi.waitFor(() =>
    expect(button(wrapper, "New list").attributes("disabled")).toBeUndefined(),
  );
  finish(["https://pod.example/old-account/"]);
  await flushPromises();
  expect(button(wrapper, "New list").attributes("disabled")).toBeUndefined();
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
  expect(wrapper.get(".todo-location").text()).toBe(
    "https://pod.example/new-account/concord/personal/todos.json",
  );
});
