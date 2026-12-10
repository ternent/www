/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { offlineNavigation } from "./utils/offline-navigation";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision?: string | null }>;
};

void self.skipWaiting();
clientsClaim();

// Navigation must reach the network before the precache can match generated HTML.
registerRoute(
  ({ request }) => request.mode === "navigate",
  new NetworkFirst({
    cacheName: "app-pages",
    plugins: [{ handlerDidError: offlineNavigation }],
  }),
);

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  ({ request }) => request.destination === "image" || request.destination === "font",
  new CacheFirst({
    cacheName: "app-media",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 60 * 60 * 24 * 30,
      }),
    ],
  }),
);

registerRoute(
  // Pod documents can also use /v1/ paths and must not enter this cache.
  ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/v1/"),
  new NetworkFirst({ cacheName: "app-api" }),
);
