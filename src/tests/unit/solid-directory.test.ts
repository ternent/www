import { afterEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import SolidDirectory from "@/modules/solid-workspace/SolidDirectory.vue";
import { createSolidPod } from "../fixtures/solid-pod";

const root = "https://pod.example/documents/";
const encode = (value: string) => new TextEncoder().encode(value);
const mounted: VueWrapper[] = [];
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()));
function show(fetchDocument: typeof fetch, folder = root) {
  const wrapper = mount(SolidDirectory, {
    props: { root, folder, fetch: fetchDocument, disabled: false, version: 0 },
  });
  mounted.push(wrapper);
  return wrapper;
}
async function loaded(wrapper: VueWrapper) {
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Pod files"]').attributes("aria-busy")).toBe("false"),
  );
}

test("the directory shows folders and all files without downloading their contents", async () => {
  const pod = createSolidPod();
  pod.addFolder(`${root}Plans/`);
  pod.set(`${root}todos.json`, encode("not read during listing"));
  pod.set(`${root}photo.png`, encode("not a to-do document"));
  const wrapper = show(pod.fetch);
  await loaded(wrapper);
  expect(
    wrapper.findAll(".directory-entry").map((entry) => entry.attributes("aria-label")),
  ).toEqual(["Open folder Plans", "Open photo.png", "Open todos.json"]);
  expect(pod.requests).toEqual([{ method: "GET", url: root }]);
  await wrapper.get('[aria-label="Open photo.png"]').trigger("click");
  expect(wrapper.emitted("open")).toEqual([[`${root}photo.png`]]);
  expect(pod.requests).toHaveLength(1);
  await wrapper.setProps({ disabled: true });
  expect(wrapper.get('[aria-label="Open todos.json"]').attributes("disabled")).toBeDefined();
});

test("breadcrumbs navigate back through the Pod's folder hierarchy", async () => {
  const pod = createSolidPod();
  const wrapper = show(pod.fetch, `${root}Plans/Drafts/`);
  await loaded(wrapper);
  const crumbs = wrapper.findAll('[aria-label="Folder path"] button');
  expect(crumbs.map((crumb) => crumb.text())).toEqual(["Workspace", "Plans", "Drafts"]);
  expect(crumbs[2]!.attributes("aria-current")).toBe("location");
  await crumbs[1]!.trigger("click");
  expect(wrapper.emitted("navigate")).toEqual([[`${root}Plans/`]]);
});

test("a failed folder read is visible and can retry", async () => {
  const pod = createSolidPod();
  pod.set(`${root}todos.json`, encode("metadata only"));
  let denied = true;
  const fetchDocument: typeof fetch = (input, init) =>
    denied
      ? Promise.resolve(new Response(null, { status: 403, statusText: "Forbidden" }))
      : pod.fetch(input, init);
  const wrapper = show(fetchDocument);
  await loaded(wrapper);
  expect(wrapper.get('[role="alert"]').text()).toContain("403");
  expect(wrapper.find(".directory-entry").exists()).toBe(false);
  denied = false;
  await wrapper.get('[role="alert"] button').trigger("click");
  await loaded(wrapper);
  expect(wrapper.find('[aria-label="Open todos.json"]').exists()).toBe(true);
});

test("a late folder response cannot replace the current folder's entries", async () => {
  const pod = createSolidPod();
  pod.set(`${root}Next/latest.json`, encode("metadata only"));
  let release!: (response: Response) => void;
  const fetchDocument: typeof fetch = (input, init) =>
    String(input) === root
      ? new Promise((resolve) => {
          release = resolve;
        })
      : pod.fetch(input, init);
  const wrapper = show(fetchDocument);
  await vi.waitFor(() => expect(typeof release).toBe("function"));
  await wrapper.setProps({ folder: `${root}Next/` });
  await loaded(wrapper);
  expect(wrapper.find('[aria-label="Open latest.json"]').exists()).toBe(true);
  const late = new Response(`<${root}> <http://www.w3.org/ns/ldp#contains> <${root}old.json> .`, {
    headers: { "Content-Type": "text/turtle" },
  });
  Object.defineProperty(late, "url", { value: root });
  release(late);
  await flushPromises();
  await vi.waitFor(() => expect(wrapper.findAll(".directory-entry")).toHaveLength(1));
  expect(wrapper.get(".directory-entry").text()).toBe("latest.json");
});
