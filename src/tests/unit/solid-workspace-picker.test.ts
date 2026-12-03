import { afterEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import SolidWorkspacePicker from "@/modules/solid-workspace/SolidWorkspacePicker.vue";
import { workspaceUrl } from "@/modules/solid-workspace/workspace";
import { createSolidPod } from "../fixtures/solid-pod";

const root = "https://pod.example/alice/";
const mounted: VueWrapper[] = [];
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()));
function show(fetchDocument: typeof fetch, preferredUrl = "") {
  const wrapper = mount(SolidWorkspacePicker, {
    props: { pod: root, fetch: fetchDocument, preferredUrl, disabled: false },
  });
  mounted.push(wrapper);
  return wrapper;
}
async function idle(wrapper: VueWrapper) {
  await vi.waitFor(() =>
    expect(wrapper.get('[aria-label="Solid workspace"]').attributes("aria-busy")).toBe("false"),
  );
}
function seed(pod: ReturnType<typeof createSolidPod>, podRoot: string, name: string) {
  const url = workspaceUrl(podRoot, name);
  pod.set(
    `${url}.ternent.json`,
    new TextEncoder().encode(JSON.stringify({ format: "ternent-workspace", version: 1, name })),
  );
  return { url, name };
}

test("multiple workspaces require a choice unless a remembered workspace matches", async () => {
  const pod = createSolidPod();
  const personal = seed(pod, root, "Personal");
  seed(pod, root, "Work");
  const picker = show(pod.fetch);
  await idle(picker);
  expect(picker.emitted("select")!.at(-1)).toEqual([null]);
  expect(picker.get("details").attributes("open")).toBeDefined();
  await picker.get("#solid-workspace").setValue(personal.url);
  expect(picker.emitted("select")!.at(-1)).toEqual([personal]);
  const remembered = show(pod.fetch, personal.url);
  await idle(remembered);
  expect(remembered.emitted("select")!.at(-1)).toEqual([personal]);
  expect(pod.requests.every((request) => request.method === "GET")).toBe(true);
});

test("denied discovery stays visible and retries without losing the entered name", async () => {
  const pod = createSolidPod();
  let denied = true;
  const fetchDocument: typeof fetch = (input, init) =>
    denied ? Promise.resolve(new Response(null, { status: 403 })) : pod.fetch(input, init);
  const picker = show(fetchDocument);
  await idle(picker);
  expect(picker.get('[role="alert"]').text()).toContain("403");
  await picker.get("#solid-workspace-name").setValue("My workspace");
  denied = false;
  await picker.get('[role="alert"] button').trigger("click");
  await idle(picker);
  expect(picker.find('[role="alert"]').exists()).toBe(false);
  expect(picker.get<HTMLInputElement>("#solid-workspace-name").element.value).toBe("My workspace");
});

test("a failed creation retains the workspace name and permits retry", async () => {
  const pod = createSolidPod();
  pod.failNextWrite();
  const picker = show(pod.fetch);
  await idle(picker);
  await picker.get("#solid-workspace-name").setValue("Retry");
  await picker.get("form").trigger("submit");
  await idle(picker);
  expect(picker.get('[role="alert"]').text()).toContain("Network");
  expect(picker.get<HTMLInputElement>("#solid-workspace-name").element.value).toBe("Retry");
  await picker.get("form").trigger("submit");
  await idle(picker);
  expect(picker.emitted("select")!.at(-1)).toEqual([
    { url: workspaceUrl(root, "Retry"), name: "Retry" },
  ]);
});

test("a late response from another Pod cannot replace the selected workspace", async () => {
  const pod = createSolidPod();
  seed(pod, root, "Old");
  const otherRoot = "https://pod.example/other/";
  const other = seed(pod, otherRoot, "Current");
  let release!: () => void;
  const fetchDocument: typeof fetch = async (input, init) => {
    if (String(input) === `${root}ternent/`)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    return pod.fetch(input, init);
  };
  const picker = show(fetchDocument);
  await vi.waitFor(() => expect(typeof release).toBe("function"));
  expect(picker.text()).toContain("Finding workspaces");
  await picker.setProps({ pod: otherRoot });
  await idle(picker);
  expect(picker.emitted("select")!.at(-1)).toEqual([other]);
  release();
  await flushPromises();
  expect(picker.emitted("select")!.at(-1)).toEqual([other]);
});
