import { createIdentity } from "@ternent/identity";
import { createDocument, defineModel, openDocument } from "@ternent/concord";

const alice = await createIdentity();
export const note = defineModel<{ text: string }>({
  id: "example.private-note",
  version: 1,
  initial: () => ({ text: "" }),
  reduce(_state, event, { author, version }) {
    if (author.id !== alice.publicIdentity.id) throw new Error("Not an allowed author.");
    if (version !== 1 || event.type !== "note.set" || typeof event.data !== "string")
      throw new Error("Unsupported event.");
    return { text: event.data };
  },
});

const doc = await createDocument({ model: note, identity: alice });
const permission = await doc.createPermission("Private notes");
doc.stage({ type: "note.set", data: "A private note." }, { permission });
await doc.commit();

export const bytes = doc.export();
const reopened = await openDocument(bytes, { model: note, identity: alice });
export const text = reopened.state.text;
