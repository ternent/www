import { expect, test, vi } from "vite-plus/test";
import { createIdentity } from "@ternent/identity";
import { createDocument } from "@ternent/concord";
import { openLedger } from "@ternent/ledger";
import { createSolidAdapter } from "@ternent/concord/adapters/solid";
import { getPodUrlAll } from "@inrupt/solid-client";
import { TodoDocument } from "../../modules/solid-todos/document";
import { todosModel } from "../../modules/solid-todos/model";
import { createSolidPod } from "../fixtures/solid-pod";
import { folderPath, readDirectory } from "../../modules/solid-workspace/directory";

const url = "https://pod.example/documents/todos.json";
test("the Solid SDK lists container metadata without filtering files or reading their contents", async () => {
  const pod = createSolidPod();
  const root = "https://pod.example/documents/";
  pod.addFolder(`${root}Weekend%20plans/`);
  pod.set(`${root}image.png`, new TextEncoder().encode("not read"));
  pod.set(`${root}todos.json`, new TextEncoder().encode("not read"));
  expect(await readDirectory(root, pod.fetch)).toEqual([
    { url: `${root}Weekend%20plans/`, name: "Weekend plans", folder: true },
    { url: `${root}image.png`, name: "image.png", folder: false },
    { url: `${root}todos.json`, name: "todos.json", folder: false },
  ]);
  expect(pod.requests).toEqual([{ method: "GET", url: root }]);
  expect(folderPath(root, `${root}Weekend%20plans/`)).toEqual([
    { url: root, name: "Workspace" },
    { url: `${root}Weekend%20plans/`, name: "Weekend plans" },
  ]);
  expect(() => folderPath(root, "https://pod.example/documents-other/")).toThrow("inside");
});
test("the published Solid SDK discovers storage through public WebID and authenticated extended-profile reads", async () => {
  const webId = "https://id.example/alice";
  const root = "https://storage.example/opaque-pod-id/";
  const profile = `${root}profile`;
  const publicFetch = vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(`<${webId}> <http://www.w3.org/2000/01/rdf-schema#seeAlso> <${profile}> .`, {
        headers: { "Content-Type": "text/turtle" },
      }),
  );
  const requested: string[] = [];
  const authenticatedFetch: typeof fetch = async (input) => {
    requested.push(String(input));
    return new Response(`<${webId}> <http://www.w3.org/ns/pim/space#storage> <${root}> .`, {
      headers: { "Content-Type": "text/turtle" },
    });
  };
  try {
    expect(await getPodUrlAll(webId, { fetch: authenticatedFetch })).toEqual([root]);
    expect(publicFetch).toHaveBeenCalledWith(webId, expect.anything());
    expect(requested).toContain(profile);
  } finally {
    publicFetch.mockRestore();
  }
});
async function setup() {
  const pod = createSolidPod();
  const storage = createSolidAdapter({ fetch: pod.fetch });
  const identity = await createIdentity();
  const document = await TodoDocument.create(url, identity);
  return { pod, storage, identity, document };
}

test("real signed to-dos support CRUD and reopen from identical stored bytes with another signer", async () => {
  const { pod, storage, identity, document } = await setup();
  expect(document.dirty).toBe(true);
  await document.add("Buy milk", identity);
  expect(pod.requests).toHaveLength(0);
  const todo = document.state.todos[0]!;
  await document.update({ ...todo, title: "Buy oat milk", done: true }, identity);
  await document.push(storage);
  expect(document.dirty).toBe(false);
  expect(pod.get(url)?.bytes).toEqual(document.export());
  expect((await openLedger(document.export())).head).toBe(document.head);
  const otherIdentity = await createIdentity();
  const reopened = await TodoDocument.open(url, otherIdentity, storage);
  expect(reopened.state.todos).toEqual([{ ...todo, title: "Buy oat milk", done: true }]);
  await reopened.add("A shared edit", otherIdentity);
  await reopened.remove(todo.id, otherIdentity);
  await reopened.push(storage);
  await document.pull(storage, identity);
  expect(document.state.todos.map((item) => item.title)).toEqual(["A shared edit"]);
  expect(document.dirty).toBe(false);
});

test("blank creates and edits leave accepted history and state untouched", async () => {
  const { identity, document } = await setup();
  await document.add("Keep me", identity);
  const bytes = document.export();
  const todo = document.state.todos[0]!;
  await expect(document.add("   ", identity)).rejects.toThrow("title");
  await expect(document.update({ ...todo, title: "\n" }, identity)).rejects.toThrow("title");
  expect(document.export()).toEqual(bytes);
  expect(document.state.todos).toEqual([todo]);
});

test("stale writes and divergent pulls preserve local commits and the winning remote document", async () => {
  const { storage, identity, document } = await setup();
  await document.push(storage);
  const other = await TodoDocument.open(url, identity, storage);
  await document.add("Remote wins the write", identity);
  await document.push(storage);
  await other.add("Keep my local work", identity);
  const local = other.export();
  await expect(other.push(storage)).rejects.toMatchObject({ status: 412 });
  expect(other.needsPull).toBe(true);
  await expect(other.pull(storage, identity)).rejects.toThrow("different history");
  expect(other.conflict).toBe(true);
  expect(other.export()).toEqual(local);
  await expect(other.push(storage)).rejects.toThrow("Pull");
  expect((await TodoDocument.open(url, identity, storage)).export()).toEqual(document.export());
});

test("pulling an ancestor keeps local edits and enables a conditional push", async () => {
  const { storage, identity, document } = await setup();
  await document.push(storage);
  await document.add("Local edit", identity);
  const bytes = document.export();
  await document.pull(storage, identity);
  expect(document.export()).toEqual(bytes);
  expect(document.dirty).toBe(true);
  await document.push(storage);
  expect((await TodoDocument.open(url, identity, storage)).export()).toEqual(bytes);
});

test("a lost push response is reconciled by pull without duplicating local commits", async () => {
  const { pod, storage, identity, document } = await setup();
  await document.add("Keep exactly once", identity);
  pod.loseNextWriteResponse();
  const bytes = document.export();
  await expect(document.push(storage)).rejects.toThrow("response lost");
  expect(document.export()).toEqual(bytes);
  expect(document.needsPull).toBe(true);
  await expect(document.push(storage)).rejects.toThrow("Pull");
  await document.pull(storage, identity);
  expect(document.needsPull).toBe(false);
  expect(document.dirty).toBe(false);
  expect(document.export()).toEqual(bytes);
});

test("a failed first push can retry create-only after pull confirms the file is absent", async () => {
  const { pod, storage, identity, document } = await setup();
  pod.failNextWrite();
  await expect(document.push(storage)).rejects.toThrow("Network");
  await expect(document.pull(storage, identity)).rejects.toMatchObject({ status: 404 });
  expect(document.needsPull).toBe(false);
  expect(document.dirty).toBe(true);
  await document.push(storage);
  expect(document.dirty).toBe(false);
});

test("tampering, foreign models, unavailable entries and rejected batches cannot replace accepted state", async () => {
  const { pod, storage, identity, document } = await setup();
  await document.add("Trusted title", identity);
  await document.push(storage);
  const accepted = document.export();
  const foreign = await createDocument({ model: { ...todosModel, id: "another.model" }, identity });
  const hidden = await createDocument({ model: todosModel, identity: await createIdentity() });
  const permission = await hidden.createPermission("Hidden");
  hidden.stage(
    { type: "todo.put", data: { id: "hidden", title: "Unavailable", done: false } },
    { permission },
  );
  await hidden.commit();
  const invalid = await createDocument({
    model: { ...todosModel, reduce: (state) => state },
    identity,
  });
  invalid.stage({ type: "todo.remove", data: { id: "does-not-exist" } });
  await invalid.commit();
  const tampered = new TextEncoder().encode(
    new TextDecoder().decode(accepted).replace("Trusted title", "Forged title"),
  );
  for (const bytes of [
    tampered,
    foreign.export(),
    hidden.export(),
    invalid.export(),
    new TextEncoder().encode("not JSON"),
  ]) {
    pod.set(url, bytes);
    await expect(document.pull(storage, identity)).rejects.toThrow();
    expect(document.export()).toEqual(accepted);
    expect(document.state.todos[0]?.title).toBe("Trusted title");
    expect(document.needsPull).toBe(true);
    await expect(TodoDocument.open(url, identity, storage)).rejects.toThrow();
  }
});

test("a valid remote rollback or unrelated document cannot silently replace the accepted list", async () => {
  const { pod, storage, identity, document } = await setup();
  await document.push(storage);
  const old = document.export();
  await document.add("Already saved", identity);
  await document.push(storage);
  const current = document.export();
  for (const bytes of [old, (await TodoDocument.create(url, identity)).export()]) {
    pod.set(url, bytes);
    await expect(document.pull(storage, identity)).rejects.toThrow("different history");
    expect(document.export()).toEqual(current);
  }
});

test("locking preserves public document bytes and cancels an edit waiting to use its signer", async () => {
  const { identity, document } = await setup();
  await document.add("Keep on lock", identity);
  const bytes = document.export();
  const pending = document.add("Do not sign after locking", identity);
  document.lock();
  await expect(pending).rejects.toThrow("Unlock");
  expect(document.export()).toEqual(bytes);
  await document.add("After unlocking", identity);
  expect(document.state.todos).toHaveLength(2);
});

test("competing operations reject without discarding the accepted edit", async () => {
  const { identity, document } = await setup();
  const first = document.add("First", identity);
  await expect(document.add("Second", identity)).rejects.toThrow("Wait");
  await first;
  expect(document.state.todos.map((todo) => todo.title)).toEqual(["First"]);
});
