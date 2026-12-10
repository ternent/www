const cryptoReady = vi.hoisted(async () => {
  const { webcrypto } = await import("node:crypto");
  const { Buffer } = await import("node:buffer");
  // jsdom and native Web Crypto must agree on the byte-array realm.
  vi.stubGlobal("Uint8Array", Object.getPrototypeOf(Buffer.prototype).constructor);
  vi.stubGlobal("crypto", webcrypto);
});
import { webcrypto } from "node:crypto";
import { flushPromises, mount } from "@vue/test-utils";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { routes } from "@/routes";
import App from "@/App.vue";
import { NotesSession } from "@/modules/examples/session";

const cleanups: Array<() => void> = [];
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

async function open(path: string, withShell = false) {
  await cryptoReady;
  // jsdom supplies DOM APIs; real Node Web Crypto supplies the browser's cryptographic primitives.
  vi.stubGlobal("crypto", webcrypto);
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push(path);
  await router.isReady();
  const host = document.createElement("div");
  document.body.append(host);
  if (withShell) {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
  }
  const wrapper = mount(withShell ? App : RouterView, {
    attachTo: host,
    global: { plugins: [router], stubs: { ThemeModeToggle: true } },
  });
  cleanups.push(() => {
    wrapper.unmount();
    host.remove();
  });
  await vi.waitFor(
    () => {
      const error = wrapper.find('[role="alert"]');
      expect(error.exists(), error.exists() ? error.text() : "").toBe(false);
      expect(wrapper.get("#notes-reader").findAll("option")).toHaveLength(4);
    },
    { timeout: 2_000 },
  );
  return { router, wrapper };
}

test("inspection opens the committed example in the standalone tool with its reader context", async () => {
  const { router, wrapper } = await open("/examples", true);
  expect(wrapper.get("main h1").text()).toBe("Notes");
  expect(wrapper.find(".site-header").exists()).toBe(true);
  expect(wrapper.find(".site-footer").exists()).toBe(true);
  expect(wrapper.find(".workbench-header").exists()).toBe(false);
  expect(wrapper.get('.header-tools a[href="/inspect"] strong').text()).toBe("Inspect a document");
  expect(wrapper.get('.site-footer a[href="/inspect"]').text()).toBe("Inspect a document");
  expect(
    wrapper.findAll(".tool-frame .tool-navigation a").map((link) => link.attributes("href")),
  ).toEqual(["/examples", "/examples/solid", "/examples/seal", "/demo/identity"]);
  expect(wrapper.find('.tool-navigation a[href="/inspect"]').exists()).toBe(false);
  expect(wrapper.get(".tool-frame .tool-heading h1").text()).toBe("Notes");
  const head = wrapper.get(".head-label").attributes("title");
  expect(wrapper.find(".entry-inspector").exists()).toBe(false);
  expect(wrapper.find(".view-bar").exists()).toBe(false);
  await wrapper.get('[data-test="inspect-document"]').trigger("click");
  await vi.waitFor(() => expect(wrapper.find(".file-summary").exists()).toBe(true));
  expect(router.currentRoute.value.path).toBe("/inspect");
  expect(wrapper.get(".file-facts").text()).toContain(head);
  expect(wrapper.get(".viewer-caption").text()).toContain("Example snapshot · Alice");
  await router.push("/inspect/entries");
  await flushPromises();
  expect(wrapper.get(".readable-code").text()).toContain("A document you can take with you");
  await router.push("/examples");
  await flushPromises();
  expect(wrapper.get(".head-label").attributes("title")).toBe(head);
}, 15_000);

test("a failed save retains editor content and offers committed history without retrying", async () => {
  const { wrapper, router } = await open("/examples", true);
  const save = vi
    .spyOn(NotesSession.prototype, "put")
    .mockRejectedValueOnce(new Error("Could not sign the change."));
  cleanups.push(() => save.mockRestore());
  await wrapper.get("#note-title").setValue("Keep this failed save");
  await wrapper.get("#note-body").setValue("My unfinished content");
  await wrapper.get(".note-editor").trigger("submit");
  await vi.waitFor(() =>
    expect(wrapper.get('[role="alert"]').text()).toContain("Your edits are still here"),
  );
  expect(wrapper.get('.note-editor button[type="submit"]').text()).toContain("Inspect history");
  expect(wrapper.get("#notes-reader").attributes("disabled")).toBeDefined();
  expect(
    wrapper
      .findAll(".reader-options button")
      .every((button) => button.attributes("disabled") !== undefined),
  ).toBe(true);
  expect(save).toHaveBeenCalledTimes(1);
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(false);
  expect(wrapper.get<HTMLInputElement>("#note-title").element.value).toBe("Keep this failed save");
  await wrapper.get('[role="alert"] .text-button').trigger("click");
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/inspect/history"));
  await router.push("/examples");
  await flushPromises();
  expect(wrapper.get<HTMLTextAreaElement>("#note-body").element.value).toBe(
    "My unfinished content",
  );
  expect(wrapper.get('.note-editor button[type="submit"]').text()).toContain("Sign & commit");
  expect(save).toHaveBeenCalledTimes(1);
}, 15_000);

test("unfinished editor text survives the standalone inspector hand-off without changing the reader or history", async () => {
  const { router, wrapper } = await open("/examples", true);
  const head = wrapper.get(".head-label").attributes("title");
  await wrapper.get("#note-title").setValue("Keep this unfinished edit");
  await wrapper.get('[data-test="inspect-document"]').trigger("click");
  await vi.waitFor(() => expect(wrapper.find(".file-summary").exists()).toBe(true));
  expect(wrapper.get(".file-facts").text()).toContain(head);
  await router.push("/examples");
  await flushPromises();
  expect(wrapper.get<HTMLInputElement>("#note-title").element.value).toBe(
    "Keep this unfinished edit",
  );
  expect(wrapper.get("#notes-reader").attributes("disabled")).toBeDefined();
  expect(wrapper.get(".head-label").attributes("title")).toBe(head);
}, 15_000);

test("the Notes guide preserves the selected reader, unfinished editor and committed history", async () => {
  const { wrapper } = await open("/examples", true);
  await wrapper
    .findAll(".reader-options button")
    .find((item) => item.text() === "Bob")!
    .trigger("click");
  await vi.waitFor(() =>
    expect(wrapper.get<HTMLSelectElement>("#notes-reader").element.value).toBe("bob"),
  );
  const head = wrapper.get(".head-label").attributes("title");
  await wrapper.get("#note-title").setValue("Do not include this private draft");
  await wrapper.get("#note-body").setValue("Unfinished text stays here");
  const editor = wrapper.get("#note-body").element;
  await wrapper.get(".build-entry").trigger("click");
  expect(wrapper.get(".build-guide h2").text()).toBe("Build a private note");
  expect(wrapper.get(".guide-brief pre").text()).not.toContain("Do not include this private draft");
  await wrapper.get('[aria-label="Close build guide"]').trigger("click");
  expect(wrapper.get("#note-body").element).toBe(editor);
  expect(wrapper.get<HTMLTextAreaElement>("#note-body").element.value).toBe(
    "Unfinished text stays here",
  );
  expect(wrapper.get<HTMLInputElement>("#note-title").element.value).toBe(
    "Do not include this private draft",
  );
  expect(wrapper.get<HTMLSelectElement>("#notes-reader").element.value).toBe("bob");
  expect(wrapper.get(".head-label").attributes("title")).toBe(head);
}, 15_000);

test("the compact commit strip stages in memory while Inspector receives only committed history", async () => {
  const { router, wrapper } = await open("/examples", true);
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(false);
  const head = wrapper.get(".head-label").attributes("title");
  await wrapper.get(".auto-commit input").setValue(false);
  await vi.waitFor(() =>
    expect(wrapper.get(".commit-summary").text()).toContain("Changes will be staged"),
  );
  await wrapper.get("#note-title").setValue("A staged edit");
  await wrapper.get(".note-editor").trigger("submit");
  await vi.waitFor(() => expect(wrapper.get(".commit-summary").text()).toContain("1 staged event"));
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(false);
  await wrapper.get('[data-test="inspect-document"]').trigger("click");
  await vi.waitFor(() => expect(wrapper.find(".file-summary").exists()).toBe(true));
  expect(wrapper.get(".file-facts").text()).toContain(head);
  await router.push("/examples");
  await flushPromises();
  expect(wrapper.get(".commit-summary").text()).toContain("1 staged event");
  const commit = wrapper
    .findAll(".commit-strip button")
    .find((button) => button.text().includes("Commit changes"))!;
  await commit.trigger("click");
  await vi.waitFor(() => expect(wrapper.get(".head-label").attributes("title")).not.toBe(head));
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(true);
  expect(wrapper.get(".commit-summary").text()).toContain("Changes will be staged");
}, 15_000);

test("granting Bob historical read access keeps notebook editing disabled and plaintext visible to other readers", async () => {
  const { wrapper } = await open("/examples");
  const collection = (name: string) =>
    wrapper.findAll(".group-button").find((button) => button.text().includes(name))!;
  const reader = (name: string) => wrapper.get("#notes-reader").setValue(name.toLowerCase());
  await collection("Alice").trigger("click");
  const grant = wrapper
    .findAll(".group-access button")
    .find((button) => button.text().includes("Grant Bob"))!;
  await grant.trigger("click");
  await vi.waitFor(() =>
    expect(wrapper.get(".group-access button").text()).toContain("recorded grant"),
  );
  expect(wrapper.get(".group-access button").attributes("disabled")).toBeDefined();
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(true);
  await reader("Bob");
  await vi.waitFor(() =>
    expect(wrapper.get<HTMLSelectElement>("#notes-reader").element.value).toBe("bob"),
  );
  expect(wrapper.get(".entry-list").text()).toContain("The quiet notebook");
  expect(wrapper.find(".head-label.just-committed").exists()).toBe(false);
  expect(wrapper.get(".note-editor fieldset").attributes("disabled")).toBeDefined();
  await collection("Shared").trigger("click");
  expect(wrapper.get(".note-editor fieldset").attributes("disabled")).toBeUndefined();
  await reader("Eve");
  await vi.waitFor(() =>
    expect(wrapper.get<HTMLSelectElement>("#notes-reader").element.value).toBe("eve"),
  );
  expect(wrapper.get(".locked-editor").text()).toContain("Locked for this reader");
  expect(wrapper.find(".note-editor").exists()).toBe(false);
  expect(wrapper.get(".locked-summary").text()).toContain("1 encrypted batch");
  await collection("Plaintext").trigger("click");
  expect(wrapper.get(".entry-list").text()).toContain("A document you can take with you");
  expect(wrapper.get(".note-editor fieldset").attributes("disabled")).toBeDefined();
}, 15_000);
