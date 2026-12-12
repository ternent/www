import { expect, test } from "vite-plus/test";
import { openLedger } from "@ternent/ledger";
import { createDocument } from "@ternent/concord";
import { createIdentity } from "@ternent/identity";
import { createNotesModel } from "../../modules/examples/model";
import { NotesSession } from "../../modules/examples/session";

test("readers reconstruct different states from identical signed bytes, with plaintext visible without granted keys", async () => {
  const app = await NotesSession.create();
  const bytes = app.export();
  expect((await openLedger(bytes)).head).toBe(app.handle.head);
  expect(app.state.notes).toHaveLength(3);
  for (const [reader, readable, unreadable] of [
    ["bob", 2, 1],
    ["eve", 1, 2],
    ["none", 1, 2],
  ] as const) {
    await app.switchReader(reader);
    expect(app.export()).toEqual(bytes);
    expect(app.state.notes).toHaveLength(readable);
    expect(app.handle.unreadable).toBe(unreadable);
    expect(app.state.notes[0]?.title).toBe("A document you can take with you");
  }
});

test("sharing a decryption key unlocks historical batches without granting model writing authority", async () => {
  const app = await NotesSession.create();
  await app.grantBob("private");
  await app.switchReader("bob");
  expect(app.canDecrypt("private")).toBe(true);
  expect(app.state.notes.some((note) => note.id === "private")).toBe(true);
  const before = app.export();
  // Cross the model interface directly to test authority independently of disabled UI controls.
  expect(() =>
    app.handle.stage(
      {
        type: "note.put",
        data: { id: "private", audience: "private", title: "Overwrite", body: "No." },
      },
      { permission: app.permissionIds.private },
    ),
  ).toThrow("does not allow this author");
  expect(app.canWrite("private")).toBe(false);
  expect(app.export()).toEqual(before);
});

test("reader changes adopt identity and replayed state together", async () => {
  const app = await NotesSession.create();
  const previous = app.handle;
  const switching = app.switchReader("bob");
  expect(app.reader).toBe("alice");
  expect(app.handle).toBe(previous);
  await switching;
  expect(app.reader).toBe("bob");
  expect(app.state.notes).toHaveLength(2);
});

test("self-contained upserts in another collection cannot overwrite private notes", async () => {
  const app = await NotesSession.create();
  await app.switchReader("bob");
  await app.put({ id: "private", audience: "shared", title: "Separate note", body: "Shared." });
  await app.switchReader("alice");
  expect(app.state.notes.filter((note) => note.id === "private")).toHaveLength(2);
});

test("staging previews stay in memory and block switching readers, permissions and draft scopes", async () => {
  const app = await NotesSession.create();
  await app.setMode("draft");
  const before = app.export();
  await app.put({
    id: "draft",
    audience: "document",
    title: "Uncommitted",
    body: "Only in memory.",
  });
  expect(app.export()).toEqual(before);
  expect(app.state.notes).toHaveLength(3);
  expect(app.draft?.state.notes).toHaveLength(4);
  await expect(app.switchReader("bob")).rejects.toThrow("Commit or discard");
  await expect(app.grantBob("private")).rejects.toThrow("Commit or discard");
  await expect(
    app.put({ id: "other", audience: "private", title: "Other scope", body: "" }),
  ).rejects.toThrow("one permission");
  await expect(app.put({ id: "bad", audience: "document", title: "", body: "" })).rejects.toThrow(
    "Use a title",
  );
  expect(app.draft?.events).toHaveLength(1);
  await app.commit();
  expect(app.draft).toBeNull();
  expect(app.export()).not.toEqual(before);
  await app.put({ id: "discard", audience: "document", title: "Throw away", body: "" });
  const committed = app.export();
  await app.discard();
  expect(app.export()).toEqual(committed);
});

test("exports preserve canonical signed bytes and ciphertext without revealing protected titles", async () => {
  const app = await NotesSession.create();
  const bytes = app.export();
  expect(app.json).not.toContain("The quiet notebook");
  expect(app.json).toContain("A document you can take with you");
  await app.switchReader("bob");
  await app.load(bytes);
  expect(app.export()).toEqual(bytes);
  expect((await openLedger(app.export())).head).toBe(app.handle.head);
  await app.switchReader("none");
  await app.load(bytes);
  expect(app.state.notes).toHaveLength(1);
  expect(app.handle.unreadable).toBe(2);
});

test("tampering, noncanonical input, unsupported models and oversized imports preserve the accepted session", async () => {
  const app = await NotesSession.create();
  const before = app.export();
  const state = app.state;
  const tampered = app.json.replace("A document you can take with you", "Changed title");
  await expect(app.load(new TextEncoder().encode(tampered))).rejects.toThrow();
  const signature = JSON.parse(app.json).commits.at(-1).proof.signature;
  await expect(
    app.load(
      new TextEncoder().encode(
        app.json.replace(signature, `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`),
      ),
    ),
  ).rejects.toThrow("invalid proof");
  await expect(app.load(new TextEncoder().encode(app.json + "\n"))).rejects.toThrow("canonical");
  await expect(app.load(new Uint8Array(2 * 1024 * 1024 + 1))).rejects.toThrow("2 MiB");
  await expect(app.load(new TextEncoder().encode("not JSON"))).rejects.toThrow();
  const foreign = await createDocument({
    identity: await createIdentity(),
    model: { ...createNotesModel([], ""), id: "another.application" },
  });
  await expect(app.load(foreign.export())).rejects.toThrow();
  const retired = new TextEncoder().encode('{"format":"concord-ledger","version":"1"}');
  await expect(app.load(retired)).rejects.toThrow();
  expect(app.export()).toEqual(before);
  expect(app.state).toBe(state);
});

test("a successful commit can be recovered after refreshing the local history view fails", async () => {
  const app = await NotesSession.create();
  const previous = app.history.head;
  const exportCommitted = app.handle.export.bind(app.handle);
  let failRefresh = true;
  app.handle.export = () => {
    if (failRefresh) {
      failRefresh = false;
      throw new Error("Refresh interrupted.");
    }
    return exportCommitted();
  };
  await expect(
    app.put({
      id: "recover-save",
      audience: "document",
      title: "Keep this commit",
      body: "Committed before refresh failed.",
    }),
  ).rejects.toThrow("Refresh interrupted");
  expect(app.history.head).toBe(previous);
  expect(app.state.notes.some((note) => note.id === "recover-save")).toBe(true);
  await app.refreshHistory();
  expect(app.history.head).not.toBe(previous);
  expect((await openLedger(app.export())).head).toBe(app.handle.head);
});
