import { mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter, createMemoryHistory } from "vue-router";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import App from "@/App.vue";
import HeaderTools from "@/components/HeaderTools.vue";
import RouteInspect from "@/routes/inspect/RouteInspect.vue";
import { useThemeMode } from "@/modules/ui";
import { appConfig } from "@/app/config/app.config";
import { replaceVisibleSection, consumeSectionScroll } from "@/routes/home/navigation";

const Story = {
  template:
    '<main id="main-content" tabindex="-1"><section id="overview"><h1>Story</h1></section><section id="idea"><h2>The idea</h2></section></main>',
};
const Examples = { template: '<main id="main-content" tabindex="-1"><h1>Examples</h1></main>' };
const cleanups: Array<() => void> = [];

async function setup() {
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn(() => 0),
  );
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: Story, meta: { storySection: "overview" } },
      { path: "/idea", component: Story, meta: { storySection: "idea" } },
      { path: "/examples", component: Examples },
      { path: "/inspect/:pathMatch(.*)*", component: RouteInspect },
      { path: "/:pathMatch(.*)*", component: Story },
    ],
  });
  await router.push("/");
  await router.isReady();
  const host = document.createElement("div");
  document.body.append(host);
  const wrapper = mount(App, {
    attachTo: host,
    global: {
      plugins: [router],
      stubs: { Logo: true, ThemeModeToggle: true },
    },
  });
  cleanups.push(() => {
    wrapper.unmount();
    host.remove();
  });
  await flushPromises();
  return { wrapper, router };
}

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe("site keyboard navigation", () => {
  it("skips the header and focuses the main content", async () => {
    const { wrapper } = await setup();
    await wrapper.get(".skip-link").trigger("click");
    expect(document.activeElement).toBe(wrapper.get("main").element);
  });

  it("returns focus to the mobile menu button on Escape", async () => {
    const { wrapper } = await setup();
    await wrapper.get(".mobile-menu").trigger("click");
    await wrapper.get("#site-navigation").trigger("keydown", { key: "Escape" });
    expect(wrapper.get(".mobile-menu").attributes("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(wrapper.get(".mobile-menu").element);
  });

  it("opens tool navigation and returns focus to Tools on Escape", async () => {
    const { wrapper } = await setup();
    const summary = wrapper.get<HTMLElement>(".header-tools summary");
    await summary.trigger("click");
    expect(wrapper.get<HTMLDetailsElement>(".header-tools").element.open).toBe(true);
    const inspector = wrapper.get<HTMLAnchorElement>('.header-tools a[href="/inspect"]');
    inspector.element.focus();
    await inspector.trigger("keydown", { key: "Escape" });
    expect(wrapper.get<HTMLDetailsElement>(".header-tools").element.open).toBe(false);
    expect(document.activeElement).toBe(summary.element);
  });

  it("keeps server-rendered icon themes stable while mounted icons follow the client mode", async () => {
    const theme = useThemeMode();
    const previous = theme.mode.value;
    cleanups.push(() => theme.setTheme(previous));
    theme.setTheme("light");
    const { wrapper, router } = await setup();
    const html = await renderToString(createSSRApp(HeaderTools).use(router));
    expect(html).toContain(`data-theme="concord-${appConfig.defaultThemeMode}"`);
    expect(
      wrapper.get('.header-tools a[href="/examples"] .tool-icon').attributes("data-theme"),
    ).toBe("concord-light");
  });

  it("exposes all tools in both navigation surfaces and highlights only the current tool", async () => {
    const { wrapper, router } = await setup();
    expect(wrapper.get(".brand-mark").attributes("aria-label")).toBe("ternent home");
    expect(wrapper.find(".site-footer .footer-brand").exists()).toBe(false);
    expect(wrapper.get(".site-footer .footer-name").text()).toBe("Ternent");
    expect(wrapper.get(".site-footer .footer-name").attributes("href")).toBe("/");
    expect(wrapper.find('.site-footer a[href="https://github.com/samternent/home"]').exists()).toBe(
      false,
    );
    expect(wrapper.get(".footer-bottom").text()).not.toContain("ternent.dev");
    expect(wrapper.findAll(".header-tools strong").map((item) => item.text())).toEqual([
      "Notes",
      "Solid to-dos",
      "Inspect a document",
      "Verify content",
      "Identity",
    ]);
    for (const [path, palette] of [
      ["/examples", "concord"],
      ["/examples/solid", "concord"],
      ["/inspect", "ledger"],
      ["/examples/seal", "proof"],
      ["/demo/identity", "aurora"],
    ]) {
      expect(
        wrapper.get(`.header-tools a[href="${path}"] .tool-icon`).attributes("data-theme"),
      ).toMatch(new RegExp(`^${palette}-(light|dark)$`));
    }
    for (const [path, destination] of [
      ["/examples", "/examples"],
      ["/examples/solid", "/examples/solid"],
      ["/examples/seal", "/examples/seal"],
      ["/inspect/verification", "/inspect"],
      ["/demo/identity/recover", "/demo/identity"],
    ]) {
      await router.push("/");
      await flushPromises();
      expect(wrapper.find(`.site-footer a[href="${destination}"]`).exists()).toBe(true);
      await router.push(path!);
      await flushPromises();
      expect(wrapper.get(".app-shell").classes().includes("tools-shell")).toBe(
        !path!.startsWith("/inspect"),
      );
      const current = wrapper.findAll('.header-tools a[aria-current="page"]');
      expect(current).toHaveLength(1);
      expect(current[0]!.attributes("href")).toBe(destination);
    }
  });

  it("closes both mobile and tool navigation after choosing a destination", async () => {
    const { wrapper, router } = await setup();
    await wrapper.get(".mobile-menu").trigger("click");
    await wrapper.get(".header-tools summary").trigger("click");
    await wrapper.get('.header-tools a[href="/examples"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/examples");
    expect(wrapper.get<HTMLDetailsElement>(".header-tools").element.open).toBe(false);
    expect(wrapper.get(".mobile-menu").attributes("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(wrapper.get("main h1").element);
  });

  it("focuses the destination on navigation without stealing focus during scroll updates", async () => {
    const { wrapper, router } = await setup();
    expect(wrapper.get(".app-shell").classes()).toContain("homepage-shell");
    const menu = wrapper.get(".mobile-menu").element as HTMLButtonElement;
    menu.focus();
    await replaceVisibleSection(router, "idea");
    await flushPromises();
    expect(document.activeElement).toBe(menu);
    expect(wrapper.get(".app-shell").classes()).toContain("homepage-shell");
    consumeSectionScroll("/idea");
    await router.push("/examples");
    await flushPromises();
    expect(document.activeElement).toBe(wrapper.get("main h1").element);
    expect(wrapper.get(".app-shell").classes()).not.toContain("homepage-shell");
    expect(wrapper.get(".app-shell").classes()).toContain("tools-shell");
    await router.push("/inspect");
    await flushPromises();
    expect(wrapper.get(".app-shell").classes()).toContain("inspector-shell");
    expect(wrapper.get(".app-shell").classes()).not.toContain("tools-shell");
    expect(wrapper.get(".app-shell").classes()).not.toContain("homepage-shell");
  });
});
