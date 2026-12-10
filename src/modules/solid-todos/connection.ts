import { onScopeDispose, ref, shallowRef, triggerRef, watch } from "vue";
import type { Session } from "@inrupt/solid-client-authn-browser";

export function useSolidConnection() {
  const session = shallowRef<Session | null>(null);
  const connected = ref(false);
  const pods = shallowRef<string[]>([]);
  const discovering = ref(false);
  const discoveryError = ref("");
  let discovery = 0;
  let disposed = false;
  const sync = () => {
    connected.value = Boolean(session.value?.info.isLoggedIn);
    triggerRef(session);
  };
  const expired = () => {
    connected.value = false;
  };
  onScopeDispose(() => {
    disposed = true;
    discovery++;
    const events = session.value?.events;
    events?.off("login", sync);
    events?.off("sessionRestore", sync);
    events?.off("logout", expired);
    events?.off("sessionExpired", expired);
    events?.off("error", expired);
  });
  async function discoverPods() {
    const request = ++discovery;
    const current = session.value;
    discovering.value = false;
    discoveryError.value = "";
    if (!connected.value || !current) return;
    if (!current.info.webId) {
      discoveryError.value = "Your Solid session did not provide a WebID.";
      return;
    }
    const webId = current.info.webId;
    discovering.value = true;
    try {
      const { getPodUrlAll } = await import("@inrupt/solid-client");
      if (request !== discovery) return;
      const locations = await getPodUrlAll(webId, { fetch: current.fetch });
      if (request === discovery) pods.value = locations;
    } catch (error) {
      if (request === discovery)
        discoveryError.value =
          error instanceof Error ? error.message : "Could not discover your Pod storage.";
    } finally {
      if (request === discovery) discovering.value = false;
    }
  }
  watch(
    () => (connected.value ? (session.value?.info.webId ?? "") : null),
    () => {
      pods.value = [];
      void discoverPods();
    },
  );
  async function getSession() {
    if (!session.value) {
      const { getDefaultSession } = await import("@inrupt/solid-client-authn-browser");
      if (disposed) throw new Error("This Solid connection is closed.");
      session.value = getDefaultSession();
      session.value.events.on("login", sync);
      session.value.events.on("sessionRestore", sync);
      session.value.events.on("logout", expired);
      session.value.events.on("sessionExpired", expired);
      session.value.events.on("error", expired);
    }
    return session.value;
  }
  async function restore() {
    const current = await getSession();
    try {
      await current.handleIncomingRedirect({ restorePreviousSession: true });
    } finally {
      sync();
    }
  }
  async function connect(issuer: string) {
    const url = new URL(issuer);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.hash)
      throw new Error("Enter a Solid provider URL.");
    await (
      await getSession()
    ).login({
      oidcIssuer: issuer.trim(),
      redirectUrl: new URL("/examples/solid", window.location.origin).href,
      clientName: "ternent.dev to-dos",
    });
    sync();
  }
  async function disconnect() {
    try {
      await session.value?.logout({ logoutType: "app" });
    } finally {
      sync();
    }
  }
  return {
    session,
    connected,
    pods,
    discovering,
    discoveryError,
    discoverPods,
    restore,
    connect,
    disconnect,
  };
}
