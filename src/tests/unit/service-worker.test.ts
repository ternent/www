import type { RegisterSWOptions } from "vite-plugin-pwa/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlineNavigation } from "@/utils/offline-navigation";

const pwa = vi.hoisted(() => ({
  options: {} as RegisterSWOptions,
  register: vi.fn(),
}));
const worker = vi.hoisted(() => ({ route: vi.fn(), precache: vi.fn() }));
vi.mock("workbox-core", () => ({ clientsClaim: vi.fn() }));
vi.mock("workbox-precaching", () => ({
  precacheAndRoute: worker.precache,
  cleanupOutdatedCaches: vi.fn(),
}));
vi.mock("workbox-routing", () => ({ registerRoute: worker.route }));
vi.mock("workbox-strategies", () => ({
  NetworkFirst: class {
    constructor(public options: object) {}
  },
  CacheFirst: class {
    constructor(public options: object) {}
  },
}));
vi.mock("workbox-expiration", () => ({ ExpirationPlugin: class {} }));
vi.mock("virtual:pwa-register", () => ({
  registerSW: (options: RegisterSWOptions) => {
    pwa.options = options;
    pwa.register();
  },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  pwa.options = {};
  vi.stubGlobal("navigator", { serviceWorker: {} });
});

describe("worker navigation priority", () => {
  it("handles navigation before precached HTML and scopes API caching to this origin", async () => {
    const skipWaiting = vi.fn().mockResolvedValue(undefined);
    const manifest = [{ url: "index.html", revision: "release" }];
    vi.stubGlobal("self", { skipWaiting, __WB_MANIFEST: manifest });
    await import("@/sw");
    const { NetworkFirst } = await import("workbox-strategies");
    const [navigate, handler] = worker.route.mock.calls[0]!;
    expect(navigate({ request: { mode: "navigate" } })).toBe(true);
    expect(navigate({ request: { mode: "cors" } })).toBe(false);
    expect(handler).toBeInstanceOf(NetworkFirst);
    expect(handler.options.cacheName).toBe("app-pages");
    expect(handler.options.plugins[0].handlerDidError).toBeTypeOf("function");
    expect(worker.route.mock.invocationCallOrder[0]).toBeLessThan(
      worker.precache.mock.invocationCallOrder[0]!,
    );
    expect(worker.precache).toHaveBeenCalledWith(manifest);
    const [api] = worker.route.mock.calls[2]!;
    expect(api({ url: new URL("https://ternent.dev/v1/test"), sameOrigin: true })).toBe(true);
    expect(api({ url: new URL("https://pod.example/v1/test"), sameOrigin: false })).toBe(false);
    expect(skipWaiting).toHaveBeenCalledOnce();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("release updates on refresh", () => {
  it("checks for a worker update when the refreshed page registers", async () => {
    const { default: register } = await import("@/utils/registerSW");
    const update = vi.fn().mockResolvedValue(undefined);
    register();
    pwa.options.onRegisteredSW?.("/sw.js", { update } as unknown as ServiceWorkerRegistration);
    expect(update).toHaveBeenCalledOnce();
    expect(pwa.options.immediate).toBe(true);
  });

  it("does not reload an open tool when a worker activates", async () => {
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    const { default: register } = await import("@/utils/registerSW");
    register();
    expect(pwa.options.onNeedReload).toBeTypeOf("function");
    pwa.options.onNeedReload?.();
    expect(reload).not.toHaveBeenCalled();
  });

  it("handles a worker update check failing without an unhandled rejection", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("offline");
    const update = vi.fn().mockRejectedValue(failure);
    const { default: register } = await import("@/utils/registerSW");
    register();
    pwa.options.onRegisteredSW?.("/sw.js", { update } as unknown as ServiceWorkerRegistration);
    await Promise.resolve();
    expect(warn).toHaveBeenCalledWith("service worker update check failed", failure);
  });

  it("supports browsers without service workers", async () => {
    vi.stubGlobal("navigator", {});
    const { default: register } = await import("@/utils/registerSW");
    register();
    expect(pwa.register).not.toHaveBeenCalled();
  });
});

describe("offline page fallback", () => {
  it.each([
    ["/", "/index.html"],
    ["/examples?draft=local", "/examples.html"],
    ["/inspect/history?example=notes&focus=commit", "/inspect/history.html"],
    ["/playground/history", "/playground/history.html"],
    ["/examples/solid/", "/examples/solid.html"],
    ["/examples/solid.html", "/examples/solid.html"],
  ])("uses the corresponding cached page for %s", async (path, file) => {
    const cached = new Response("cached page");
    const match = vi.fn().mockResolvedValue(cached);
    vi.stubGlobal("caches", { match });
    expect(await offlineNavigation({ request: new Request(`https://ternent.dev${path}`) })).toBe(
      cached,
    );
    expect(match).toHaveBeenCalledExactlyOnceWith(`https://ternent.dev${file}`, {
      ignoreSearch: true,
    });
  });

  it("uses the offline page when no generated page is cached", async () => {
    const offline = new Response("offline");
    const match = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(offline);
    vi.stubGlobal("caches", { match });
    expect(await offlineNavigation({ request: new Request("https://ternent.dev/unknown") })).toBe(
      offline,
    );
    expect(match).toHaveBeenLastCalledWith("https://ternent.dev/offline.html", {
      ignoreSearch: true,
    });
  });

  it("returns a network error when there is no offline content", async () => {
    vi.stubGlobal("caches", { match: vi.fn().mockResolvedValue(undefined) });
    const response = await offlineNavigation({ request: new Request("https://ternent.dev/") });
    expect(response.type).toBe("error");
  });
});
