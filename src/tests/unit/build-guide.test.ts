import { mount, flushPromises, RouterLinkStub } from "@vue/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { routeLocationKey } from "vue-router";
import ToolPage from "@/components/ToolPage.vue";
import { buildBrief, buildGuides, installCommand } from "@/modules/build-guides/guides";
import { useThemeMode } from "@/modules/ui";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

function setup(writeText?: (text: string) => Promise<void>) {
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: writeText ? { writeText } : undefined,
  });
  const host = document.createElement("div");
  document.body.append(host);
  const wrapper = mount(ToolPage, {
    attachTo: host,
    global: {
      provide: { [routeLocationKey as symbol]: { path: "/examples" } },
      stubs: { RouterLink: RouterLinkStub },
    },
    props: { title: "Notes", description: "Try a note.", guide: buildGuides.notes },
    slots: { default: '<input aria-label="Draft" value="Keep my draft" />' },
  });
  cleanups.push(() => {
    wrapper.unmount();
    host.remove();
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  });
  return wrapper;
}

test("the guide starts closed, preserves the mounted demo and restores entry focus on Escape", async () => {
  const wrapper = setup();
  const entry = wrapper.get<HTMLButtonElement>(".build-entry");
  const draft = wrapper.get<HTMLInputElement>('[aria-label="Draft"]').element;
  expect(entry.attributes("aria-expanded")).toBe("false");
  expect(wrapper.find(".build-guide").exists()).toBe(false);
  await entry.trigger("click");
  expect(wrapper.get(".build-guide").attributes("id")).toBe(entry.attributes("aria-controls"));
  expect(wrapper.get<HTMLDetailsElement>(".guide-code").element.open).toBe(false);
  expect(wrapper.get<HTMLDetailsElement>(".guide-brief").element.open).toBe(false);
  await wrapper.get(".guide-code summary").trigger("keydown", { key: "Escape" });
  expect(wrapper.find(".build-guide").exists()).toBe(false);
  expect(document.activeElement).toBe(entry.element);
  expect(wrapper.get('[aria-label="Draft"]').element).toBe(draft);
  expect(draft.value).toBe("Keep my draft");
});

test("copy actions use the displayed command, tested code and static agent brief", async () => {
  const writeText = vi.fn(async (_text: string) => {});
  const wrapper = setup(writeText);
  await wrapper.get(".build-entry").trigger("click");
  const actions = [
    ['[aria-label="Copy install command"]', installCommand(buildGuides.notes)],
    [".code-top button", buildGuides.notes.code],
    [".agent-actions button", buildBrief(buildGuides.notes)],
  ];
  for (const [selector, expected] of actions) {
    await wrapper.get(selector!).trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenLastCalledWith(expected);
    expect(wrapper.get('[role="status"]').text()).toContain("copied.");
  }
  expect(writeText.mock.calls[2]![0]).not.toContain("Keep my draft");
});

test("library colours stay on small package markers and follow the site mode without retheming the page", async () => {
  const theme = useThemeMode();
  const previous = theme.mode.value;
  cleanups.push(() => theme.setTheme(previous));
  theme.setTheme("dark");
  const wrapper = setup();
  await wrapper.get(".build-entry").trigger("click");
  const draft = wrapper.get('[aria-label="Draft"]').element;
  expect(wrapper.get("main").attributes("data-theme")).toBeUndefined();
  expect(wrapper.findAll(".package-dot").map((dot) => dot.attributes("data-theme"))).toEqual([
    "concord-dark",
    "aurora-dark",
  ]);
  theme.setTheme("light");
  await flushPromises();
  expect(wrapper.findAll(".package-dot").map((dot) => dot.attributes("data-theme"))).toEqual([
    "concord-light",
    "aurora-light",
  ]);
  await wrapper.setProps({ guide: buildGuides.identity });
  expect(wrapper.findAll(".package-dot").map((dot) => dot.attributes("data-theme"))).toEqual([
    "aurora-light",
    "armour-light",
  ]);
  expect(wrapper.get('[aria-label="Draft"]').element).toBe(draft);
  expect(wrapper.get("main").attributes("data-theme")).toBeUndefined();
});

test("clipboard failure exposes selectable code and brief instead of reporting success", async () => {
  const wrapper = setup();
  await wrapper.get(".build-entry").trigger("click");
  await wrapper.get(".code-top button").trigger("click");
  expect(wrapper.get<HTMLDetailsElement>(".guide-code").element.open).toBe(true);
  expect(wrapper.get(".guide-code pre").text()).toBe(buildGuides.notes.code.trim());
  await wrapper.get(".agent-actions button").trigger("click");
  expect(wrapper.get<HTMLDetailsElement>(".guide-brief").element.open).toBe(true);
  expect(wrapper.get(".guide-brief pre").text()).toBe(buildBrief(buildGuides.notes));
  expect(wrapper.get('[role="status"]').text()).toBe("Copy unavailable. Select the text to copy.");
});

test("an older clipboard completion cannot replace feedback for the latest request", async () => {
  let finish!: () => void;
  const writeText = vi
    .fn<(text: string) => Promise<void>>()
    .mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)))
    .mockRejectedValueOnce(new Error("Denied"));
  const wrapper = setup(writeText);
  await wrapper.get(".build-entry").trigger("click");
  await wrapper.get('[aria-label="Copy install command"]').trigger("click");
  await wrapper.get(".agent-actions button").trigger("click");
  await flushPromises();
  finish();
  await flushPromises();
  expect(wrapper.get('[role="status"]').text()).toBe("Copy unavailable. Select the text to copy.");
});
