import { createDocument, openDocument, type Document, type Event } from "@ternent/concord";
import { openLedger } from "@ternent/ledger";
import type { Identity } from "@ternent/identity";
import type { SolidAdapter } from "@ternent/concord/adapters/solid";
import { todosModel, type Todo, type TodosState } from "./model";

async function verifiedDocument(bytes: Uint8Array, identity: Identity) {
  const document = await openDocument(bytes, { model: todosModel, identity });
  if (document.unreadable || document.rejected.length)
    throw new Error("This file contains unavailable or rejected to-do entries.");
  return document;
}

export class TodoDocument {
  readonly url: string;
  #handle: Document<TodosState> | null;
  #identity: string | null;
  #bytes: Uint8Array;
  #head: string;
  #state: TodosState;
  #base: string | null;
  #revision: string | null;
  #busy = false;
  #unlock = 0;
  needsPull = false;
  conflict = false;

  private constructor(
    url: string,
    document: Document<TodosState>,
    identity: Identity,
    remote: { revision: string } | null,
  ) {
    this.url = url;
    this.#handle = document;
    this.#identity = identity.publicIdentity.id;
    this.#bytes = document.export();
    this.#head = document.head;
    this.#state = document.state;
    this.#base = remote ? document.head : null;
    this.#revision = remote?.revision ?? null;
  }

  static async create(url: string, identity: Identity) {
    const target = new URL(url);
    if (
      !/^https?:$/.test(target.protocol) ||
      target.hash ||
      target.username ||
      target.password ||
      target.pathname.endsWith("/")
    )
      throw new Error("Choose an HTTP(S) document URL, including a filename.");
    return new TodoDocument(
      target.href,
      await createDocument({ model: todosModel, identity }),
      identity,
      null,
    );
  }
  static async open(url: string, identity: Identity, storage: SolidAdapter) {
    const snapshot = await storage.pull(url);
    return new TodoDocument(
      new URL(url).href,
      await verifiedDocument(snapshot.bytes, identity),
      identity,
      snapshot,
    );
  }
  get state() {
    return this.#state;
  }
  get head() {
    return this.#head;
  }
  get dirty() {
    return this.#base !== this.#head;
  }
  export() {
    return new Uint8Array(this.#bytes);
  }
  lock() {
    this.#unlock++;
    this.#handle = null;
    this.#identity = null;
  }

  async #run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.#busy) throw new Error("Wait for the current operation to finish.");
    this.#busy = true;
    try {
      return await operation();
    } finally {
      this.#busy = false;
    }
  }
  async #handleFor(identity: Identity) {
    if (this.#handle && this.#identity === identity.publicIdentity.id) return this.#handle;
    const unlock = this.#unlock;
    const document = await verifiedDocument(this.#bytes, identity);
    if (unlock !== this.#unlock) throw new Error("Unlock your identity before editing.");
    this.#handle = document;
    this.#identity = identity.publicIdentity.id;
    return document;
  }
  #capture(document: Document<TodosState>) {
    const bytes = document.export();
    this.#bytes = bytes;
    this.#head = document.head;
    this.#state = document.state;
  }
  async #change(event: Event, identity: Identity) {
    return this.#run(async () => {
      const unlock = this.#unlock;
      const document = await this.#handleFor(identity);
      if (unlock !== this.#unlock) throw new Error("Unlock your identity before editing.");
      try {
        document.stage(event);
        await document.commit();
      } catch (error) {
        document.discard();
        throw error;
      }
      this.#capture(document);
    });
  }
  async add(title: string, identity: Identity) {
    await this.#change(
      { type: "todo.put", data: { id: crypto.randomUUID(), title: title.trim(), done: false } },
      identity,
    );
  }
  async update(todo: Todo, identity: Identity) {
    if (!this.state.todos.some((item) => item.id === todo.id))
      throw new Error("This to-do no longer exists.");
    await this.#change({ type: "todo.put", data: todo }, identity);
  }
  async remove(id: string, identity: Identity) {
    await this.#change({ type: "todo.remove", data: { id } }, identity);
  }
  async push(storage: SolidAdapter) {
    return this.#run(async () => {
      if (this.needsPull) throw new Error("Pull the Pod copy before pushing again.");
      try {
        const result = await storage.push(this.url, this.export(), { revision: this.#revision });
        this.#base = this.head;
        this.#revision = result.revision;
        this.needsPull = result.revision === null;
        this.conflict = false;
      } catch (error) {
        // A failed request can have reached the Pod before its response was lost.
        this.needsPull = true;
        throw error;
      }
    });
  }
  async pull(storage: SolidAdapter, identity: Identity) {
    return this.#run(async () => {
      const unlock = this.#unlock;
      try {
        const snapshot = await storage.pull(this.url);
        const document = await verifiedDocument(snapshot.bytes, identity);
        const [local, remote] = await Promise.all([
          openLedger(this.#bytes),
          openLedger(snapshot.bytes),
        ]);
        const relation = local.compare(remote);
        if (
          relation === "diverged" ||
          relation === "unrelated" ||
          (this.#base && !remote.commits.some((commit) => commit.id === this.#base))
        ) {
          this.conflict = true;
          throw new Error("The Pod has different history. Your local list is unchanged.");
        }
        if (relation !== "ahead") {
          this.#capture(document);
          if (unlock === this.#unlock) {
            this.#handle = document;
            this.#identity = identity.publicIdentity.id;
          }
        }
        this.#base = remote.head;
        this.#revision = snapshot.revision;
        this.needsPull = false;
        this.conflict = false;
      } catch (error) {
        if (
          this.#base === null &&
          !this.conflict &&
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          error.status === 404
        ) {
          this.needsPull = false;
        } else this.needsPull = true;
        throw error;
      }
    });
  }
}
