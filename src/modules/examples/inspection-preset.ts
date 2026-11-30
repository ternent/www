import { record } from "../inspector/types";
import { NotesSession } from "./session";
import type { InspectionInput } from "../inspector/handoff";

/** A fresh public demonstration, independent of the visitor's editable notes session. */
export async function loadNotesInspection(): Promise<InspectionInput> {
  const session = await NotesSession.create();
  const encrypted = session.history.commits
    .flatMap((commit) => commit.entries)
    .find((entry) => {
      const payload = entry.payload;
      return entry.kind === "concord" && record(payload) && payload.op === "encrypted";
    });
  if (!encrypted) throw new Error("The notes example has no encrypted payload to inspect.");
  return {
    bytes: session.export(),
    name: "notes-example.json",
    entryId: encrypted.id,
    focusEntries: { "encrypted-payload": encrypted.id },
  };
}
