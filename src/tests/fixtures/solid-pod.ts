export function createSolidPod(options: { strictFolders?: boolean } = {}) {
  const resources = new Map<string, { bytes: Uint8Array; revision: string }>();
  let version = 0;
  let loseWriteResponse = false;
  let failWrite = false;
  const folders = new Set<string>();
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
    const isFolder = new URL(request.url).pathname.endsWith("/");
    const folderExists =
      folders.has(request.url) ||
      [...folders, ...resources.keys()].some((url) => url.startsWith(request.url));
    if (request.method === "GET" && isFolder) {
      if (options.strictFolders && !folderExists) return new Response(null, { status: 404 });
      const children = new Set<string>();
      for (const target of [...folders, ...resources.keys()]) {
        if (!target.startsWith(request.url) || target === request.url) continue;
        const remaining = target.slice(request.url.length);
        const slash = remaining.indexOf("/");
        children.add(slash < 0 ? target : request.url + remaining.slice(0, slash + 1));
      }
      const triples = [...children]
        .map((child) => `<${request.url}> <http://www.w3.org/ns/ldp#contains> <${child}> .`)
        .join("\n");
      const response = new Response(
        `<${request.url}> a <http://www.w3.org/ns/ldp#BasicContainer> .\n${triples}`,
        { headers: { "Content-Type": "text/turtle" } },
      );
      Object.defineProperty(response, "url", { value: request.url });
      return response;
    }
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
      (request.headers.get("If-None-Match") === "*" && (existing || (isFolder && folderExists))) ||
      (request.headers.has("If-Match") && request.headers.get("If-Match") !== existing?.revision)
    )
      return new Response(null, { status: 412 });
    if (!request.headers.has("If-Match") && request.headers.get("If-None-Match") !== "*")
      throw new Error("Unconditional writes are not supported by this test Pod.");
    if (isFolder) {
      folders.add(request.url);
      const response = new Response(null, { status: 201 });
      Object.defineProperty(response, "url", { value: request.url });
      return response;
    }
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
    addFolder: (url: string) => {
      folders.add(url);
    },
    get: (url: string) => resources.get(url),
    loseNextWriteResponse: () => {
      loseWriteResponse = true;
    },
    failNextWrite: () => {
      failWrite = true;
    },
  };
}
