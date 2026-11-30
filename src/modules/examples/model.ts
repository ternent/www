import { defineModel } from "@ternent/concord";

export type Audience = "document" | "shared" | "private";
export type Note = { id: string; title: string; body: string; audience: Audience };
export type NotesState = { notes: Note[] };

export function createNotesModel(writers: readonly string[], privateWriter: string) {
  const allowed = new Set(writers);
  return defineModel<NotesState>({
    id: "dev.ternent.playground.notes",
    version: 1,
    initial: () => ({ notes: [] }),
    reduce(state, event, { author, version }) {
      if (version !== 1) throw new Error("Unsupported note version.");
      if (event.type !== "note.put" && event.type !== "note.remove")
        throw new Error("Unknown note event.");
      const input = event.data;
      if (
        !input ||
        typeof input !== "object" ||
        Array.isArray(input) ||
        typeof input.id !== "string" ||
        !input.id ||
        input.id.length > 128 ||
        typeof input.audience !== "string" ||
        !["document", "shared", "private"].includes(input.audience)
      ) {
        throw new Error("An entry needs an ID and a valid collection.");
      }
      if (
        !allowed.has(author.id) ||
        (input.audience === "private" && author.id !== privateWriter)
      ) {
        throw new Error("This demo model does not allow this author to edit that collection.");
      }
      const remaining = state.notes.filter(
        (item) => item.id !== input.id || item.audience !== input.audience,
      );
      if (event.type === "note.remove") return { notes: remaining };
      if (
        typeof input.title !== "string" ||
        !input.title.trim() ||
        input.title.length > 120 ||
        typeof input.body !== "string" ||
        input.body.length > 8000
      ) {
        throw new Error("Use a title of 1–120 characters and a body of at most 8,000 characters.");
      }
      return {
        notes: [
          ...remaining,
          {
            id: input.id,
            title: input.title,
            body: input.body,
            audience: input.audience as Audience,
          },
        ],
      };
    },
  });
}
