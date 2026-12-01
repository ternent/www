import { onScopeDispose, ref, shallowRef, triggerRef } from "vue";
import type { Session } from "@inrupt/solid-client-authn-browser";

export function useSolidConnection() {
  const session = shallowRef<Session | null>(null);
  const connected = ref(false);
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
    const events = session.value?.events;
    events?.off("login", sync);
    events?.off("sessionRestore", sync);
    events?.off("logout", expired);
    events?.off("sessionExpired", expired);
    events?.off("error", expired);
  });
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
  return { session, connected, restore, connect, disconnect };
}
