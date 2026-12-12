const cryptoReady = vi.hoisted(async () => {
  const { webcrypto } = await import("node:crypto");
  const { Buffer } = await import("node:buffer");
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer.prototype).constructor);
  vi.stubGlobal("crypto", webcrypto);
});
import { ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import App from "@/App.vue";
import { routes } from "@/routes";
import {
  useDemoIdentityApi,
  type DemoIdentityApi,
  type DemoIdentityStatus,
} from "@/modules/demo-identity";
import {
  createIdentityService,
  type ActiveIdentity,
  type IdentityOnboardingDraft,
  type StoredIdentitySummary,
} from "@/modules/demo-identity/runtime";
vi.mock("@/modules/demo-identity", () => ({ useDemoIdentityApi: vi.fn() }));
let draft: IdentityOnboardingDraft;
let active: ActiveIdentity;
let api: DemoIdentityApi;
let stored: StoredIdentitySummary | null;
const cleanups: Array<() => void> = [];
beforeAll(async () => {
  await cryptoReady;
  draft = await createIdentityService().createOnboardingDraft();
  active = {
    identityId: `identity:${draft.identity.keyId}`,
    label: draft.label,
    identity: draft.identity,
  };
});
beforeEach(() => {
  stored = null;
  const activeIdentity = ref<ActiveIdentity | null>(null);
  api = {
    status: ref<DemoIdentityStatus>("ready"),
    activeIdentity,
    lastError: ref(null),
    identity: {
      activeIdentity,
      createOnboardingDraft: vi.fn(async () => draft),
      completeOnboarding: vi.fn(async () => {
        activeIdentity.value = active;
        return active;
      }),
      recoverFromMnemonic: vi.fn(async () => {
        activeIdentity.value = active;
        return active;
      }),
      unlockWithPassword: vi.fn(async () => {
        activeIdentity.value = active;
        return active;
      }),
      getStoredIdentitySummary: vi.fn(() => stored),
      lock: vi.fn(async () => {
        activeIdentity.value = null;
      }),
    },
  };
  vi.mocked(useDemoIdentityApi).mockReturnValue(api);
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));
afterAll(() => vi.unstubAllGlobals());
async function open(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(App, { global: { plugins: [router], stubs: { ThemeModeToggle: true } } });
  cleanups.push(() => wrapper.unmount());
  await flushPromises();
  return { wrapper, router };
}

test("create keeps the phrase confirmation gate and protects unfinished setup across tools", async () => {
  const { wrapper, router } = await open("/demo/identity/create");
  expect(wrapper.get(".status-strip").text()).toContain("Encrypted when saved");
  expect(wrapper.findAll(".identity-words li")).toHaveLength(24);
  const continueButton = () =>
    wrapper.findAll("button").find((button) => button.text() === "Continue →")!;
  expect(continueButton().attributes("disabled")).toBeDefined();
  await wrapper.get('[data-test="identity-dialog-mnemonic-confirmed"]').setValue(true);
  await continueButton().trigger("click");
  expect(wrapper.get('[data-test="identity-dialog-totp-qr"]').attributes("src")).toContain(
    "data:image/",
  );
  await wrapper.get("#identity-create-password").setValue("unfinished-password");
  await wrapper.get(".build-entry").trigger("click");
  expect(wrapper.get(".build-guide h2").text()).toBe("Create a portable identity");
  expect(wrapper.get(".guide-brief pre").text()).not.toContain(draft.mnemonic);
  expect(wrapper.get(".guide-brief pre").text()).not.toContain("unfinished-password");
  await wrapper.get('[aria-label="Close build guide"]').trigger("click");
  expect(wrapper.get<HTMLInputElement>("#identity-create-password").element.value).toBe(
    "unfinished-password",
  );
  await router.push("/");
  await flushPromises();
  await router.push("/demo/identity/create");
  await flushPromises();
  expect(wrapper.get<HTMLInputElement>("#identity-create-password").element.value).toBe(
    "unfinished-password",
  );
  expect(api.identity.createOnboardingDraft).toHaveBeenCalledTimes(1);
  expect(api.identity.completeOnboarding).not.toHaveBeenCalled();
});

test("failed unlock retains credentials and a pending retry disables the form", async () => {
  stored = {
    identityId: active.identityId,
    label: active.label,
    publicKey: active.identity.publicKey,
    createdAt: draft.createdAt,
    mfaEnabled: true,
  };
  vi.mocked(api.identity.unlockWithPassword).mockRejectedValueOnce(
    new Error("Check your password and authenticator code."),
  );
  const { wrapper } = await open("/demo/identity/login");
  expect(wrapper.get(".status-strip").text()).toContain("Password unlock");
  expect(wrapper.get('[data-test="identity-dialog-unlock-handle"] code').attributes("title")).toBe(
    active.identityId,
  );
  await wrapper.get("#identity-unlock-password").setValue("wrong-password");
  await wrapper.get("#identity-unlock-totp").setValue("123456");
  await wrapper.get(".identity-form").trigger("submit");
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain("Check your password");
  expect(wrapper.get<HTMLInputElement>("#identity-unlock-password").element.value).toBe(
    "wrong-password",
  );
  let finish!: (value: ActiveIdentity) => void;
  vi.mocked(api.identity.unlockWithPassword).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await wrapper.get(".identity-form").trigger("submit");
  expect(wrapper.get("fieldset").attributes("disabled")).toBeDefined();
  expect(wrapper.get(".identity-nav").attributes("inert")).toBeDefined();
  expect(wrapper.get('[data-test="identity-dialog-unlock-submit"]').text()).toBe("Unlocking…");
  finish(active);
  await flushPromises();
  expect(wrapper.get<HTMLInputElement>("#identity-unlock-password").element.value).toBe("");
});

test("recovery failure retains the phrase and new password without presenting an unlocked identity", async () => {
  vi.mocked(api.identity.recoverFromMnemonic).mockRejectedValueOnce(
    new Error("Invalid recovery phrase."),
  );
  const { wrapper } = await open("/demo/identity/recover");
  expect(wrapper.get(".status-strip").text()).toContain("Encrypted when saved");
  expect(wrapper.get("#identity-recover-phrase").attributes("placeholder")).toContain("24 words");
  await wrapper.get("#identity-recover-phrase").setValue("an incomplete phrase");
  await wrapper.get("#identity-recover-password").setValue("new-password");
  await wrapper.get("#identity-recover-password-confirm").setValue("new-password");
  await wrapper.get(".identity-form").trigger("submit");
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain("Invalid recovery phrase");
  expect(wrapper.get<HTMLTextAreaElement>("#identity-recover-phrase").element.value).toBe(
    "an incomplete phrase",
  );
  expect(wrapper.get<HTMLInputElement>("#identity-recover-password").element.value).toBe(
    "new-password",
  );
  expect(wrapper.find(".identity-complete").exists()).toBe(false);
});
