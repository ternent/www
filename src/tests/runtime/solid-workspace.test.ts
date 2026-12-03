import { expect, test } from "vite-plus/test";
import {
  createWorkspace,
  listWorkspaces,
  readWorkspace,
  workspaceUrl,
} from "../../modules/solid-workspace/workspace";
import { createSolidPod } from "../fixtures/solid-pod";

const root = "https://pod.example/alice/";
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

test("a generic workspace creates Solid containers and a minimal create-only marker", async () => {
  const pod = createSolidPod({ strictFolders: true });
  pod.addFolder(root);
  expect(await listWorkspaces(root, pod.fetch)).toEqual([]);
  expect(pod.requests.every((request) => request.method === "GET")).toBe(true);
  const writes: Request[] = [];
  const fetchDocument: typeof fetch = (input, init) => {
    const request = new Request(input, init);
    if (request.method === "PUT") writes.push(request.clone());
    return pod.fetch(input, init);
  };
  const workspace = await createWorkspace(root, "  My workspace  ", fetchDocument);
  expect(workspace).toEqual({ url: `${root}ternent/my-workspace/`, name: "My workspace" });
  expect(writes.map((request) => request.url)).toEqual([
    `${root}ternent/`,
    workspace.url,
    `${workspace.url}.ternent.json`,
  ]);
  expect(writes.every((request) => request.headers.get("If-None-Match") === "*")).toBe(true);
  expect(
    JSON.parse(new TextDecoder().decode(pod.get(`${workspace.url}.ternent.json`)!.bytes)),
  ).toEqual({ format: "ternent-workspace", version: 1, name: "My workspace" });
  expect(await listWorkspaces(root, pod.fetch)).toEqual([workspace]);
  const count = writes.length;
  expect(await createWorkspace(root, "My workspace", fetchDocument)).toEqual(workspace);
  expect(writes).toHaveLength(count);
});

test("workspace names cannot escape the workspace home", () => {
  expect(workspaceUrl(root, "Café & plans")).toBe(`${root}ternent/caf%C3%A9-plans/`);
  for (const name of ["", " ", "../outside", "a/b", "a\\b", "bad\u0000name", "...", "x".repeat(81)])
    expect(() => workspaceUrl(root, name)).toThrow();
});

test("invalid or future workspace details are never overwritten", async () => {
  const pod = createSolidPod();
  const url = workspaceUrl(root, "Existing");
  for (const bytes of [
    encode({ format: "ternent-workspace", version: 2, name: "Existing" }),
    encode({ name: "Unrelated" }),
    new TextEncoder().encode("invalid"),
  ]) {
    pod.set(`${url}.ternent.json`, bytes);
    await expect(createWorkspace(root, "Existing", pod.fetch)).rejects.toThrow();
    expect(pod.get(`${url}.ternent.json`)!.bytes).toEqual(bytes);
  }
  expect(pod.requests.every((request) => request.method === "GET")).toBe(true);
});

test("permission failures are distinct from a missing workspace", async () => {
  const denied: typeof fetch = async () => new Response(null, { status: 403 });
  await expect(listWorkspaces(root, denied)).rejects.toThrow("403");
  await expect(createWorkspace(root, "Private", denied)).rejects.toThrow("403");
  const missing: typeof fetch = async () => new Response(null, { status: 404 });
  expect(await readWorkspace(workspaceUrl(root, "Missing"), missing)).toBeNull();
});

test("a failed marker write can retry without replacing existing folders or documents", async () => {
  const pod = createSolidPod({ strictFolders: true });
  pod.addFolder(root);
  const url = workspaceUrl(root, "Retry");
  pod.set(`${url}existing.json`, encode({ untouched: true }));
  let fail = true;
  const fetchDocument: typeof fetch = (input, init) => {
    const request = new Request(input, init);
    if (request.method === "PUT" && request.url.endsWith(".ternent.json") && fail) {
      fail = false;
      return Promise.reject(new TypeError("Network interrupted"));
    }
    return pod.fetch(input, init);
  };
  await expect(createWorkspace(root, "Retry", fetchDocument)).rejects.toThrow("Network");
  expect(await createWorkspace(root, "Retry", fetchDocument)).toEqual({ url, name: "Retry" });
  expect(JSON.parse(new TextDecoder().decode(pod.get(`${url}existing.json`)!.bytes))).toEqual({
    untouched: true,
  });
});

test("a concurrent workspace creator wins without having its marker replaced", async () => {
  const pod = createSolidPod();
  const url = workspaceUrl(root, "Team");
  const fetchDocument: typeof fetch = (input, init) => {
    const request = new Request(input, init);
    if (request.method === "PUT" && request.url.endsWith(".ternent.json"))
      pod.set(
        request.url,
        encode({ format: "ternent-workspace", version: 1, name: "Team workspace" }),
      );
    return pod.fetch(input, init);
  };
  expect(await createWorkspace(root, "Team", fetchDocument)).toEqual({
    url,
    name: "Team workspace",
  });
});
