import { openLedger } from "@ternent/ledger";
import { record, type InspectedCommit, type Inspection } from "./types";

export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export type OpenedDocument = {
  name: string;
  bytes: Uint8Array;
  source: string;
  parsed: { ok: true; value: unknown } | { ok: false; error: string };
  kind: "json" | "ledger" | "concord";
  inspection: Inspection | null;
  contextLabel?: string;
};

// Locators identify untrusted source positions, never Ledger-derived IDs.
function evidence(commits: unknown[]): InspectedCommit[] {
  return commits.map((raw, index) => {
    const body = record(raw) && record(raw.body) ? raw.body : null;
    const proof = record(raw) && record(raw.proof) ? raw.proof : null;
    const author =
      proof && typeof proof.signer === "string"
        ? proof.signer
        : proof && record(proof.signer) && typeof proof.signer.id === "string"
          ? proof.signer.id
          : "Unavailable";
    return {
      id: `record:${index + 1}`,
      author,
      createdAt: proof && typeof proof.createdAt === "string" ? proof.createdAt : "Unavailable",
      record: raw,
      entries: (body && Array.isArray(body.entries) ? body.entries : []).map((entry, offset) => ({
        id: `record:${index + 1}:${offset + 1}`,
        kind: record(entry) && typeof entry.kind === "string" ? entry.kind : "Unknown record",
        payload: record(entry) ? entry.payload : undefined,
        author,
        record: entry,
      })),
    };
  });
}

export async function inspectDocument(
  input: Uint8Array,
  name = "document.json",
): Promise<OpenedDocument> {
  if (input.byteLength > MAX_FILE_BYTES)
    throw new Error("Choose a JSON file no larger than 16 MiB.");
  const bytes = new Uint8Array(input);
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (cause) {
    throw new Error("This file is not UTF-8 text.", { cause });
  }
  const document: OpenedDocument = {
    name,
    bytes,
    source,
    parsed: { ok: false, error: "Invalid JSON" },
    kind: "json",
    inspection: null,
  };
  try {
    document.parsed = { ok: true, value: JSON.parse(source) };
  } catch (cause) {
    document.parsed = { ok: false, error: cause instanceof Error ? cause.message : "Invalid JSON" };
    return document;
  }
  const value = document.parsed.value;
  if (!record(value) || value.format !== "ledger") return document;
  document.kind = "ledger";
  const supported = value.version === 6;
  const inspection: Inspection = {
    verification: {
      integrity: supported ? "invalid" : "unsupported",
      documentId: null,
      head: null,
      checkedCommits: null,
      checkedEntries: null,
      findings: [],
    },
    history: [],
    snapshot: { entries: [] },
  };
  document.inspection = inspection;
  const rawCommits = Array.isArray(value.commits) ? value.commits : [];
  if (!supported) {
    inspection.verification.findings.push(
      "This Ledger version is not supported. Browse its original JSON and source.",
    );
    return document;
  }
  inspection.history = evidence(rawCommits);
  try {
    const history = await openLedger(bytes, { maxBytes: MAX_FILE_BYTES });
    inspection.history = history.commits.map((commit, index) => ({
      id: commit.id,
      author: commit.proof.signer.id,
      signer: commit.proof.signer,
      createdAt: commit.proof.createdAt,
      entries: commit.entries.map((entry, offset) => ({
        id: entry.id,
        kind: entry.kind,
        payload: entry.payload,
        author: commit.proof.signer.id,
        record: (rawCommits[index] as { body: { entries: unknown[] } }).body.entries[offset],
      })),
      record: rawCommits[index],
    }));
    inspection.verification = {
      integrity: "valid",
      documentId: history.documentId,
      head: history.head,
      checkedCommits: history.commits.length,
      checkedEntries: history.commits.reduce((count, commit) => count + commit.entries.length, 0),
      findings: [],
    };
  } catch (cause) {
    inspection.verification.findings.push(
      cause instanceof Error ? cause.message : "Ledger verification failed.",
    );
  }
  inspection.snapshot.entries = inspection.history.flatMap((commit) => commit.entries);
  const declaration = inspection.history[0]?.entries[0];
  if (
    declaration?.kind === "concord" &&
    record(declaration.payload) &&
    declaration.payload.op === "document"
  ) {
    document.kind = "concord";
    inspection.declaration = {
      model: typeof declaration.payload.model === "string" ? declaration.payload.model : null,
      record: declaration.payload,
    };
  }
  return document;
}
