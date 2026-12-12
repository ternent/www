import type { Grant, Json, Permission, Rejection } from "@ternent/concord";
import type { PublicIdentity } from "@ternent/identity";

export type InspectedEntry = {
  id: string;
  kind: string;
  payload: unknown;
  author: string;
  record: unknown;
};
export type InspectedCommit = {
  id: string;
  author: string;
  signer?: PublicIdentity;
  createdAt: string;
  entries: InspectedEntry[];
  record: unknown;
};
export type Verification = {
  integrity: "valid" | "invalid" | "unsupported";
  documentId: string | null;
  head: string | null;
  checkedCommits: number | null;
  checkedEntries: number | null;
  findings: string[];
};
export type ReaderInspection = {
  documentId: string;
  head: string;
  model: string;
  state: Json;
  unreadable: number;
  rejected: readonly Rejection[];
  permissions: readonly Permission[];
  grants: readonly Grant[];
};

export type Inspection = {
  verification: Verification;
  history: InspectedCommit[];
  snapshot: { entries: InspectedEntry[] };
  declaration?: { model: string | null; record: unknown };
  concord?: ReaderInspection;
};

export const short = (id: string, length = 10) =>
  (id.includes(":") ? id.slice(id.indexOf(":") + 1) : id).slice(0, length);

export function entryLabel(entry: InspectedEntry): string {
  if (entry.kind !== "concord" || !record(entry.payload)) return entry.kind;
  const names: Record<string, string> = {
    document: "Document declaration",
    identity: "Public identity",
    permission: "Permission",
    grant: "Key grant",
    events: "Recorded events",
    encrypted: "Encrypted batch",
  };
  return typeof entry.payload.op === "string" && Object.hasOwn(names, entry.payload.op)
    ? names[entry.payload.op]!
    : entry.kind;
}

export function format(input: unknown): string {
  if (typeof input === "number") return String(input);
  try {
    return JSON.stringify(input, null, 2) ?? "Unavailable";
  } catch {
    return "This value is too deep to format. Open Source to inspect the original input.";
  }
}

export function record(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === "object" && !Array.isArray(input);
}
