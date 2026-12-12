import { flushPromises, mount, shallowMount } from "@vue/test-utils";
import { nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import RouteHome from "@/routes/home/RouteHome.vue";
import { packageVersions } from "@/app/config/packages";
import { routes } from "@/routes";
import {
  consumeSectionScroll,
  replaceVisibleSection,
  sectionPaths,
} from "@/routes/home/navigation";
import { useThemeMode } from "@/modules/ui";

describe("RouteHome", () => {
  it("keeps the same story DOM during section navigation and scroll tracking", async () => {
    const router = createRouter({ history: createMemoryHistory(), routes });
    await router.push("/");
    await router.isReady();
    const wrapper = mount(RouterView, { global: { plugins: [router] } });
    try {
      const main = wrapper.get("main").element;
      const section = wrapper.get("#concord").element;
      await router.push("/concord");
      await flushPromises();
      expect(wrapper.get("main").element).toBe(main);
      expect(wrapper.get("#concord").element).toBe(section);
      await replaceVisibleSection(router, "history");
      await flushPromises();
      expect(wrapper.get("main").element).toBe(main);
      expect(wrapper.get("#concord").element).toBe(section);
    } finally {
      wrapper.unmount();
      consumeSectionScroll("/ledger");
    }
  });

  it("keeps the approved technical facts beside the hero without decorative animation", () => {
    const observer = vi.fn();
    vi.stubGlobal("IntersectionObserver", observer);
    const wrapper = shallowMount(RouteHome, {
      global: { stubs: { RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' } } },
    });
    try {
      expect(wrapper.get(".hero-specification").text()).toContain("HistorySigned, append-only");
      expect(wrapper.get(".hero-specification").text()).toContain("SignaturesML-DSA-65");
      expect(wrapper.get(".hero-specification").text()).toContain(
        "Encryptionage · ML-KEM-768 + X25519",
      );
      expect(wrapper.get(".hero-specification").text()).toContain("Content hashingSHA-256");
      expect(observer).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("keeps examples on their own route and switches package themes", async () => {
    const theme = useThemeMode();
    const previousMode = theme.mode.value;
    theme.setTheme("dark");
    const wrapper = shallowMount(RouteHome, {
      global: {
        stubs: {
          ArchitectureMap: false,
          RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
        },
      },
    });

    try {
      await nextTick();
      expect(wrapper.get("h1").text()).toContain("signed history.");
      for (const id of ["overview", "idea", "how-it-works", "open-source", "about"]) {
        expect(wrapper.find(`#${id}`).exists()).toBe(true);
      }
      expect(wrapper.find("#examples").exists()).toBe(false);
      expect(wrapper.find('a[href="/examples"]').exists()).toBe(true);
      expect(wrapper.find("#developers").exists()).toBe(false);
      for (const [section, target] of Object.entries({
        identity: "/demo/identity",
        encryption: "/inspect/entries?example=notes&focus=encrypted-payload",
        verification: "/examples/seal",
        history: "/inspect/history?example=notes&focus=latest-commit",
        concord: "/examples",
      })) {
        expect(
          wrapper.get(`#${section} .section-frame > div:first-child .text-link`).attributes("href"),
        ).toBe(target);
        expect(wrapper.get(`#${section} details`).text()).toContain("Developer details");
      }
      expect(
        wrapper
          .find(
            `#concord details a[href="https://www.npmjs.com/package/@ternent/concord/v/${packageVersions.concord}?activeTab=readme"]`,
          )
          .exists(),
      ).toBe(true);
      expect(wrapper.get("#idea .prose strong").text()).toContain(
        "Services can still help store and move that data.",
      );
      expect(wrapper.get(".hero-main .eyebrow").text()).toBe("ternent");
      expect(wrapper.get("#identity .eyebrow").text()).toBe("Identity");
      expect(wrapper.get("#concord .eyebrow").text()).toBe("Concord");
      expect(wrapper.get("#idea .eyebrow").text()).toBe("The idea");
      expect(wrapper.text()).not.toMatch(/(?:ID-01|AR-02|SL-03|LD-04|CN-05|Spec \/ ternent)/);
      expect(wrapper.get(".hero-cryptography .eyebrow").text()).toBe("Cryptography");
      expect(wrapper.get("#open-source").classes()).toContain("source-section");
      expect(wrapper.find('a[href="https://github.com/samternent/home"]').exists()).toBe(false);
      expect(wrapper.get("#about .contact-button").attributes("href")).toBe(
        "mailto:sam@ternent.dev",
      );
      expect(wrapper.get("#about .contact-button").text()).toContain("Discuss an integration");
      expect(wrapper.get("#about .contact-address").text()).toBe("sam@ternent.dev");
      const diagramLinks = wrapper.get('nav[aria-label="Runtime building blocks"]').findAll("a");
      expect(diagramLinks).toHaveLength(5);
      for (const link of diagramLinks) {
        const section = Object.entries(sectionPaths).find(
          ([, path]) => path === link.attributes("href"),
        )?.[0];
        expect(section).toBeTruthy();
        expect(wrapper.find(`#${section}`).exists()).toBe(true);
      }
      const sections = {
        identity: "aurora",
        encryption: "armour",
        verification: "proof",
        history: "ledger",
        concord: "concord",
      };
      for (const mode of ["dark", "light"] as const) {
        theme.setTheme(mode);
        await nextTick();
        for (const link of diagramLinks) {
          expect(link.attributes("data-theme")).toMatch(new RegExp(`-${mode}$`));
        }
        for (const [id, name] of Object.entries(sections)) {
          expect(wrapper.get(`#${id}`).attributes("data-theme")).toBe(`${name}-${mode}`);
        }
      }
    } finally {
      wrapper.unmount();
      theme.setTheme(previousMode);
    }
  });
});
