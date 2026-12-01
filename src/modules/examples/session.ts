import { record } from "../inspector/types";
import { createIdentity, type Identity } from "@ternent/identity";
import {
  createDocument,
  openDocument,
  type Document,
  type Model,
  type PermissionId,
} from "@ternent/concord";
import { openLedger, type History } from "@ternent/ledger";
import { createNotesModel, type Audience, type Note, type NotesState } from "./model";
import type { ReaderInspection } from "../inspector/types";

export type ActorId = "alice" | "bob" | "eve" | "none";
export type AuthoringMode = "immediate" | "draft";
export type NotesHandle = Document<NotesState>;
type Identities = Record<ActorId, Identity>;
export const actors = [
  { id: "alice", name: "Alice", initials: "A", role: "Demo author" },
  { id: "bob", name: "Bob", initials: "B", role: "Demo author" },
  { id: "eve", name: "Eve", initials: "E", role: "Reader without granted keys" },
  { id: "none", name: "Public view", initials: "—", role: "Disposable reader without grants" },
] as const;
export { short } from "../inspector/types";

export class NotesSession {
  #identities: Identities;
  #model: Model<NotesState>;
  #history: History;
  handle: NotesHandle;
  reader: ActorId = "alice";
  mode: AuthoringMode = "immediate";
  readonly permissionIds: Record<"shared" | "private", PermissionId>;

  private constructor(
    identities: Identities,
    model: Model<NotesState>,
    handle: NotesHandle,
    history: History,
    permissionIds: Record<"shared" | "private", PermissionId>,
  ) {
    this.#identities = identities;
    this.#model = model;
    this.handle = handle;
    this.#history = history;
    this.permissionIds = permissionIds;
  }
  static async create() {
    const [alice, bob, eve, none] = await Promise.all([
      createIdentity(),
      createIdentity(),
      createIdentity(),
      createIdentity(),
    ]);
    const model = createNotesModel(
      [alice.publicIdentity.id, bob.publicIdentity.id],
      alice.publicIdentity.id,
    );
    const handle = await createDocument({ model, identity: alice });
    const shared = await handle.createPermission("Shared notes");
    await handle.grantPermission(shared, bob.publicIdentity);
    const privateId = await handle.createPermission("Alice’s notebook");
    const app = new NotesSession(
      { alice, bob, eve, none },
      model,
      handle,
      await openLedger(handle.export()),
      { shared, private: privateId },
    );
    for (const note of [
      {
        id: "welcome",
        title: "A document you can take with you",
        body: "This note is plaintext. Anyone holding this file can read it. Storage access is the application’s choice.",
        audience: "document",
      },
      {
        id: "next",
        title: "Try another point of view",
        body: "Alice and Bob hold this permission’s key. Eve can read plaintext notes, but cannot decrypt this batch.",
        audience: "shared",
      },
      {
        id: "private",
        title: "The quiet notebook",
        body: "A little space for Alice. Granting Bob the key also unlocks this earlier history; it does not change the model’s authoring rules.",
        audience: "private",
      },
    ] satisfies Note[])
      await app.put(note);
    return app;
  }
  publicIdentity(actor: ActorId = this.reader) {
    return actor === "none" ? null : this.#identities[actor].publicIdentity;
  }
  actorName(id: string) {
    return actors.find((actor) => this.publicIdentity(actor.id)?.id === id)?.name ?? id;
  }
  groupName(audience: Audience) {
    return { document: "Plaintext notes", shared: "Shared notes", private: "Alice’s notebook" }[
      audience
    ];
  }
  get groups() {
    return (["document", "shared", "private"] as const).map((audience) => ({ audience }));
  }
  get json() {
    return new TextDecoder().decode(this.export());
  }
  get history() {
    return this.#history;
  }
  get state(): NotesState {
    return this.handle.state;
  }
  get draft() {
    return this.handle.draft;
  }
  export() {
    return this.#history.export();
  }
  canDecrypt(audience: Audience) {
    return (
      audience === "document" ||
      (this.reader !== "none" &&
        !!this.handle.permissions.find((p) => p.id === this.permissionIds[audience])?.canDecrypt)
    );
  }
  canWrite(audience: Audience) {
    return (
      (this.reader === "alice" || this.reader === "bob") &&
      (audience !== "private" || this.reader === "alice") &&
      this.canDecrypt(audience)
    );
  }
  grants(audience: Audience) {
    return audience === "document"
      ? []
      : this.handle.grants.filter((grant) => grant.permission === this.permissionIds[audience]);
  }
  protectedBatches(audience: Audience) {
    if (audience === "document" || this.canDecrypt(audience)) return 0;
    return this.#history.commits
      .flatMap((commit) => commit.entries)
      .filter((entry) => {
        const payload = entry.payload;
        return (
          entry.kind === "concord" &&
          record(payload) &&
          payload.op === "encrypted" &&
          payload.permission === this.permissionIds[audience]
        );
      }).length;
  }
  inspection(): ReaderInspection {
    return {
      documentId: this.#history.documentId,
      head: this.#history.head,
      model: this.#model.id,
      state: this.handle.state,
      unreadable: this.handle.unreadable,
      rejected: this.handle.rejected,
      permissions: this.handle.permissions,
      grants: this.handle.grants,
    };
  }
  #noDraft() {
    if (this.draft) throw new Error("Commit or discard the staged changes first.");
  }
  async switchReader(reader: ActorId) {
    this.#noDraft();
    const handle = await openDocument(this.export(), {
      model: this.#model,
      identity: this.#identities[reader],
    });
    this.handle = handle;
    this.reader = reader;
  }
  async setMode(mode: AuthoringMode) {
    this.#noDraft();
    this.mode = mode;
  }
  async #sync() {
    this.#history = await openLedger(this.handle.export());
  }
  async refreshHistory() {
    await this.#sync();
  }
  async put(note: Note) {
    if (!this.canWrite(note.audience)) throw new Error("This reader cannot edit this collection.");
    this.handle.stage(
      { type: "note.put", data: note },
      note.audience === "document" ? {} : { permission: this.permissionIds[note.audience] },
    );
    if (this.mode === "immediate") await this.commit();
  }
  async remove(note: Note) {
    if (!this.canWrite(note.audience)) throw new Error("This reader cannot edit this collection.");
    this.handle.stage(
      { type: "note.remove", data: { id: note.id, audience: note.audience } },
      note.audience === "document" ? {} : { permission: this.permissionIds[note.audience] },
    );
    if (this.mode === "immediate") await this.commit();
  }
  async commit() {
    await this.handle.commit();
    await this.#sync();
  }
  async discard() {
    this.handle.discard();
  }
  async grantBob(audience: Audience) {
    this.#noDraft();
    if (this.reader === "none" || audience === "document")
      throw new Error("Choose an encrypted collection and a key holder.");
    await this.handle.grantPermission(
      this.permissionIds[audience],
      this.#identities.bob.publicIdentity,
    );
    await this.#sync();
  }
  async load(bytes: Uint8Array) {
    this.#noDraft();
    if (bytes.length > 2 * 1024 * 1024)
      throw new Error("Use a document no larger than 2 MiB in this demo.");
    const reader = this.reader;
    const handle = await openDocument(bytes, {
      model: this.#model,
      identity: this.#identities[reader],
    });
    const history = await openLedger(bytes);
    this.handle = handle;
    this.#history = history;
  }
}
