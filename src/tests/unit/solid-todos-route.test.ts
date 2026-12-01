const cryptoReady = vi.hoisted(async () => {
  const { webcrypto } = await import("node:crypto");
  const { Buffer } = await import("node:buffer");
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer.prototype).constructor);
  vi.stubGlobal("crypto", webcrypto);
});
import { shallowRef } from "vue";
import { EventEmitter } from "node:events";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { createIdentity, type Identity } from "@ternent/identity";
import { createSolidAdapter } from "@ternent/adapter/solid";
import App from "@/App.vue";
import { routes } from "@/routes";
import { useDemoIdentityApi, type DemoIdentityApi } from "@/modules/demo-identity";
import type { ActiveIdentity } from "@/modules/demo-identity/runtime";
import { TodoDocument } from "@/modules/solid-todos/document";
import { createSolidPod } from "../fixtures/solid-pod";

vi.mock("@/modules/demo-identity", () => ({ useDemoIdentityApi: vi.fn() }));
vi.mock("@inrupt/solid-client-authn-browser", () => ({ getDefaultSession: () => session }));
let identity: Identity;
let active: ActiveIdentity;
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
const url = "https://pod.example/documents/todos.json";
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
  pod = createSolidPod();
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
  const activeIdentity = shallowRef<ActiveIdentity | null>(active);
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
async function open() {
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push("/examples/solid");
  await router.isReady();
  const wrapper = mount(App, { global: { plugins: [router], stubs: { ThemeModeToggle: true } } });
  cleanups.push(() => wrapper.unmount());
  await vi.waitFor(() =>
    expect(wrapper.get(".todos-workbench").attributes("aria-busy")).toBe("false"),
  );
  return { wrapper, router };
}
async function idle(wrapper: VueWrapper) {
  await vi.waitFor(() =>
    expect(wrapper.get(".todos-workbench").attributes("aria-busy")).toBe("false"),
  );
  await flushPromises();
}
async function newList(wrapper: VueWrapper) {
  await wrapper.get("#solid-document").setValue(url);
  await button(wrapper, "New list").trigger("click");
  await idle(wrapper);
}
async function add(wrapper: VueWrapper, title: string) {
  await wrapper.get("#new-todo").setValue(title);
  await wrapper.get(".todos-add").trigger("submit");
  await idle(wrapper);
}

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
  expect(wrapper.find("#solid-document").exists()).toBe(true);
  expect(pod.requests).toHaveLength(0);
});

test("CRUD stays local until Push and unfinished work survives in-app navigation", async () => {
  const { wrapper, router } = await open();
  await newList(wrapper);
  expect(wrapper.get(".todos-empty").text()).toContain("Add your first");
  expect(button(wrapper, "Add to-do").attributes("disabled")).toBeDefined();
  await add(wrapper, "Ship a small example");
  expect(pod.requests).toHaveLength(0);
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
  await wrapper.get('[aria-label="Document location"] form').trigger("submit");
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
