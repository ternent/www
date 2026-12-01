import { mount, flushPromises } from "@vue/test-utils";
import { expect, test } from "vitest";
import HelpTip from "@/components/HelpTip.vue";

test("help is available on keyboard focus and dismissed with Escape", async () => {
  const wrapper = mount(HelpTip, {
    props: { label: "About keys" },
    slots: { default: "Keys unlock encrypted content." },
  });
  const trigger = wrapper.get("button");
  const tooltip = wrapper.get('[role="tooltip"]');
  expect(tooltip.isVisible()).toBe(false);
  expect(trigger.attributes("aria-describedby")).toBe(tooltip.attributes("id"));
  await trigger.trigger("focus");
  expect(tooltip.isVisible()).toBe(true);
  await trigger.trigger("keydown", { key: "Escape" });
  expect(tooltip.isVisible()).toBe(false);
  expect(trigger.attributes("aria-expanded")).toBe("false");
  wrapper.unmount();
});

test("a tap pins help until another tap or focus leaves", async () => {
  const wrapper = mount(HelpTip, {
    props: { label: "About keys" },
    slots: { default: "Explanation" },
  });
  await wrapper.get("button").trigger("click");
  await wrapper.get(".help-tip").trigger("mouseleave");
  expect(wrapper.get('[role="tooltip"]').isVisible()).toBe(true);
  await wrapper.get("button").trigger("click");
  expect(wrapper.get('[role="tooltip"]').isVisible()).toBe(false);
  await wrapper.get("button").trigger("focus");
  await wrapper.get("button").trigger("focusout");
  expect(wrapper.get('[role="tooltip"]').isVisible()).toBe(false);
  wrapper.unmount();
});

test("hover help can be dismissed with Escape when the trigger has no focus", async () => {
  const wrapper = mount(HelpTip, {
    props: { label: "About keys" },
    slots: { default: "Explanation" },
  });
  await wrapper.get(".help-tip").trigger("mouseenter");
  expect(wrapper.get('[role="tooltip"]').isVisible()).toBe(true);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await flushPromises();
  expect(wrapper.get('[role="tooltip"]').isVisible()).toBe(false);
  wrapper.unmount();
});
