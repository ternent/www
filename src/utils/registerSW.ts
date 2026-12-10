import { registerSW } from "virtual:pwa-register";

export default function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  registerSW({
    immediate: true,
    onNeedReload() {
      // Open tools hold drafts and keys only in memory.
    },
    onRegisteredSW(_swUrl, registration) {
      void registration?.update().catch((error) => {
        console.warn("service worker update check failed", error);
      });
    },
    onRegisterError(error) {
      console.error("service worker registration error", error);
    },
  });
}
