import { describe, expect, it } from "vitest";
import { pageSeo } from "@/app/config/page-seo";
import { sectionPaths } from "@/routes/home/navigation";

describe("page metadata", () => {
  it("uses the stack name for branding while keeping domain URLs", () => {
    for (const path of [
      "/",
      "/examples",
      "/inspect",
      "/examples/seal",
      "/examples/solid",
      "/demo/identity/create",
    ]) {
      const metadata = pageSeo(path);
      expect(metadata.title).toMatch(/\| ternent$/);
      expect(metadata.meta.find((tag) => tag.property === "og:site_name")?.content).toBe("ternent");
      expect(metadata.link[0].href).toMatch(/^https:\/\/ternent\.dev\//);
      expect(JSON.parse(metadata.script[0].innerHTML).name).toBe("ternent");
    }
  });
  it("gives the Solid to-do app its own canonical and title", () => {
    expect(pageSeo("/examples/solid").title).toContain("Solid");
    expect(pageSeo("/examples/solid").link[0].href).toBe("https://ternent.dev/examples/solid");
  });
  it("gives the actual Seal proof example its own metadata", () => {
    expect(pageSeo("/examples/seal").title).toContain("Seal");
    expect(pageSeo("/examples/seal").link[0].href).toBe("https://ternent.dev/examples/seal");
  });
  it("gives the standalone inspector its own canonical and title", () => {
    for (const path of [
      "/inspect",
      "/inspect/entries",
      "/inspect/history",
      "/inspect/json",
      "/inspect/verification",
    ]) {
      expect(pageSeo(path).link[0].href).toBe("https://ternent.dev/inspect");
      expect(pageSeo(path).title).toContain("Document inspector");
    }
  });
  it("consolidates the full-story aliases under the homepage canonical", () => {
    for (const [section, path] of Object.entries(sectionPaths)) {
      if (section === "examples") continue;
      expect(pageSeo(path).link[0].href).toBe("https://ternent.dev/");
    }
  });

  it("gives examples their own metadata without duplicating inspector URLs", () => {
    for (const path of [
      "/examples",
      "/examples/json",
      "/examples/history",
      "/examples/verification",
    ]) {
      const metadata = pageSeo(path);
      expect(metadata.title).toContain("Examples");
      expect(metadata.link[0].href).toBe("https://ternent.dev/examples");
      expect(metadata.meta.find((tag) => tag.property === "og:url")?.content).toBe(
        metadata.link[0].href,
      );
    }
    expect(pageSeo("/examples").title).not.toBe(pageSeo("/").title);
  });

  it("keeps identity utility pages out of search results", () => {
    for (const path of [
      "/demo/identity/create",
      "/demo/identity/login",
      "/demo/identity/recover",
    ]) {
      expect(pageSeo(path).meta.find((tag) => tag.name === "robots")?.content).toBe(
        "noindex, follow",
      );
    }
  });
});
