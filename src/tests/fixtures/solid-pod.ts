export function createSolidPod() {
  const resources = new Map<string, { bytes: Uint8Array; revision: string }>();
  let version = 0;
  let loseWriteResponse = false;
  let failWrite = false;
  const requests: { method: string; url: string }[] = [];
  function set(url: string, bytes: Uint8Array) {
    const resource = { bytes: new Uint8Array(bytes), revision: `"${++version}"` };
    resources.set(url, resource);
    return resource;
  }
  const fetchDocument: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const existing = resources.get(request.url);
    requests.push({ method: request.method, url: request.url });
    if (request.method === "GET")
      return existing
        ? new Response(new Uint8Array(existing.bytes), { headers: { ETag: existing.revision } })
        : new Response(null, { status: 404 });
    if (request.method !== "PUT") return new Response(null, { status: 405 });
    if (failWrite) {
      failWrite = false;
      throw new TypeError("Network interrupted.");
    }
    if (
      (request.headers.get("If-None-Match") === "*" && existing) ||
      (request.headers.has("If-Match") && request.headers.get("If-Match") !== existing?.revision)
    )
      return new Response(null, { status: 412 });
    if (!request.headers.has("If-Match") && request.headers.get("If-None-Match") !== "*")
      throw new Error("Unconditional writes are not supported by this test Pod.");
    const next = set(request.url, new Uint8Array(await request.arrayBuffer()));
    if (loseWriteResponse) {
      loseWriteResponse = false;
      throw new TypeError("Write response lost.");
    }
    return new Response(null, { status: existing ? 204 : 201, headers: { ETag: next.revision } });
  };
  return {
    fetch: fetchDocument,
    requests,
    set,
    get: (url: string) => resources.get(url),
    loseNextWriteResponse: () => {
      loseWriteResponse = true;
    },
    failNextWrite: () => {
      failWrite = true;
    },
  };
}
