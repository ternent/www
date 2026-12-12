import { beforeAll, expect, test } from "vite-plus/test";
import { createLedger, createWriter, openLedger } from "@ternent/ledger";
import { createDocument, defineModel } from "@ternent/concord";
import { createIdentity } from "@ternent/identity";
import { inspectDocument, MAX_FILE_BYTES } from "../../modules/inspector/document";
import {
  applyInspectionContext,
  sendToInspector,
  takeInspection,
  type InspectionContext,
} from "../../modules/inspector/handoff";
import { entryLabel } from "../../modules/inspector/types";

const encode = (input: string) => new TextEncoder().encode(input);
let ledgerBytes: Uint8Array;
let concordBytes: Uint8Array;
let malformedDeclaration: Uint8Array;
let exampleContext: InspectionContext;
let laterConcordBytes: Uint8Array;
beforeAll(async () => {
  const signer = await createIdentity();
  const genesis = await createLedger({ signer });
  const writer = createWriter(genesis, signer);
  writer.append({ kind: "receipt", payload: { total: 120, description: "A public receipt" } });
  ledgerBytes = (await writer.commit()).export();
  const model = defineModel({
    id: "a.foreign.application",
    version: 4,
    initial: () => ({ count: 0 }),
    reduce: (state: { count: number }) => ({ count: state.count + 1 }),
  });
  const created = await createDocument({ identity: signer, model });
  const permission = await created.createPermission("Protected receipts");
  created.stage({ type: "receipt", data: "My private title" }, { permission });
  await created.commit();
  concordBytes = created.export();
  const history = await openLedger(concordBytes);
  exampleContext = {
    label: "Example snapshot",
    report: {
      documentId: history.documentId,
      head: created.head,
      model: model.id,
      state: created.state,
      unreadable: created.unreadable,
      rejected: created.rejected,
      permissions: created.permissions,
      grants: created.grants,
    },
  };
  created.stage({ type: "receipt", data: "Later" }, { permission });
  await created.commit();
  laterConcordBytes = created.export();
  malformedDeclaration = (
    await createLedger({
      signer,
      entries: [{ kind: "concord", payload: { op: "document", model: 123 } }],
    })
  ).export();
});

test("matching reader context supplies committed application state without changing original bytes", async () => {
  const doc = await inspectDocument(concordBytes);
  expect(doc.inspection?.concord).toBeUndefined();
  applyInspectionContext(doc, exampleContext);
  expect(doc.contextLabel).toBe("Example snapshot");
  expect(doc.inspection?.concord?.state).toEqual({ count: 1 });
  expect(doc.bytes).toEqual(concordBytes);
  expect(doc.source).not.toContain("My private title");
});

test("stale, unrelated-model and invalid-file reader reports cannot become trusted application state", async () => {
  const later = await inspectDocument(laterConcordBytes);
  applyInspectionContext(later, exampleContext);
  expect(later.contextLabel).toBeUndefined();
  const otherModel = await inspectDocument(concordBytes);
  applyInspectionContext(otherModel, {
    ...exampleContext,
    report: { ...exampleContext.report, model: "other" },
  });
  expect(otherModel.inspection?.concord).toBeUndefined();
  const invalid = await inspectDocument(encode(new TextDecoder().decode(concordBytes) + "\n"));
  applyInspectionContext(invalid, exampleContext);
  expect(invalid.inspection?.concord).toBeUndefined();
});

test("the one-time handoff detaches bytes and reader context from subsequent caller mutations", () => {
  const bytes = new Uint8Array(concordBytes);
  const context = structuredClone(exampleContext);
  sendToInspector({ bytes, name: "example.json", context });
  bytes.fill(0);
  context.report.head = "changed";
  const received = takeInspection();
  expect(received?.bytes).toEqual(concordBytes);
  expect(received?.context?.report.head).toBe(exampleContext.report.head);
  expect(takeInspection()).toBeNull();
});

test("signed malformed Concord records remain public evidence without being described as accepted declarations", async () => {
  const doc = await inspectDocument(malformedDeclaration);
  expect(doc.inspection?.verification.integrity).toBe("valid");
  expect(doc.inspection?.history).toHaveLength(1);
  expect(doc.inspection?.declaration).toEqual({
    model: null,
    record: { op: "document", model: 123 },
  });
  expect(doc.inspection?.concord).toBeUndefined();
});

test("Ledger verifies exact canonical bytes and displays the original stored records without fabricated fields", async () => {
  const input = new Uint8Array(ledgerBytes);
  const doc = await inspectDocument(input, "receipt.json");
  expect(doc.kind).toBe("ledger");
  expect(doc.inspection?.verification).toMatchObject({
    integrity: "valid",
    checkedCommits: 2,
    checkedEntries: 1,
  });
  const entry = doc.inspection?.snapshot.entries[0];
  expect(entry?.payload).toEqual({ total: 120, description: "A public receipt" });
  expect(entry?.id).toMatch(/^entry:/);
  expect(entry?.record).not.toHaveProperty("id");
  expect(doc.source).toBe(new TextDecoder().decode(ledgerBytes));
  input.fill(0);
  expect(doc.bytes).toEqual(ledgerBytes);
});

test("Ledger resolves stored signer references while Inspector preserves their original records", async () => {
  const raw = JSON.parse(new TextDecoder().decode(ledgerBytes));
  expect(raw.version).toBe(6);
  expect(typeof raw.commits[1].proof.signer).toBe("string");
  const doc = await inspectDocument(ledgerBytes);
  const commit = doc.inspection!.history[1]!;
  expect(commit.signer).toMatchObject({
    id: raw.commits[1].proof.signer,
    version: 4,
    algorithm: "ML-DSA-65",
  });
  expect(commit.record).toEqual(raw.commits[1]);
  expect(commit.signer).not.toHaveProperty("encryptionPublicKey");
});

test("public identity bundles are labelled without treating publication as application replay", async () => {
  const doc = await inspectDocument(concordBytes);
  const publication = doc.inspection!.snapshot.entries.find(
    (entry) => (entry.payload as { op?: string }).op === "identity",
  )!;
  expect(entryLabel(publication)).toBe("Public identity");
  expect(publication.payload).toMatchObject({
    identity: { version: 4, algorithm: "ML-DSA-65", encryptionPublicKey: expect.any(String) },
  });
  expect(doc.inspection!.concord).toBeUndefined();
});

test("unknown, forward and repeated full signers expose only untrusted source evidence", async () => {
  const first = await createIdentity();
  const second = await createIdentity();
  const writer = createWriter(await createLedger({ signer: first }), second);
  writer.append({ kind: "receipt", payload: "Second author" });
  const source = new TextDecoder().decode((await writer.commit()).export());
  const raw = JSON.parse(source);
  const firstSigner = JSON.stringify(raw.commits[0].proof.signer);
  const forward = source.replace(firstSigner, JSON.stringify(second.publicIdentity.id));
  const sameAuthor = new TextDecoder().decode(ledgerBytes);
  const reference = JSON.parse(sameAuthor).commits[1].proof.signer;
  const storedReference = `"signer":${JSON.stringify(reference)}`;
  const unknown = sameAuthor.replace(
    storedReference,
    `"signer":${JSON.stringify(`identity:${"0".repeat(64)}`)}`,
  );
  const repeated = sameAuthor.replace(
    storedReference,
    `"signer":${JSON.stringify(JSON.parse(sameAuthor).commits[0].proof.signer)}`,
  );
  for (const [altered, finding] of [
    [unknown, "unknown signer"],
    [forward, "unknown signer"],
    [repeated, "must reference"],
  ]) {
    const doc = await inspectDocument(encode(altered!));
    expect(doc.inspection!.verification).toMatchObject({
      integrity: "invalid",
      documentId: null,
      head: null,
      checkedCommits: null,
      checkedEntries: null,
    });
    expect(doc.inspection!.verification.findings[0]).toContain(finding);
    expect(
      doc.inspection!.history.every((commit) => !commit.signer && commit.id.startsWith("record:")),
    ).toBe(true);
    expect(doc.inspection!.concord).toBeUndefined();
    expect(doc.source).toBe(altered);
  }
  const untrusted = await inspectDocument(encode(unknown));
  expect(untrusted.inspection!.history[1]!.author).toBe(`identity:${"0".repeat(64)}`);
});

test("foreign Concord models expose their declared model and encrypted records without loading a model or identity", async () => {
  const doc = await inspectDocument(concordBytes);
  expect(doc.kind).toBe("concord");
  expect(doc.inspection?.verification.integrity).toBe("valid");
  expect(doc.inspection?.declaration?.model).toBe("a.foreign.application");
  expect(doc.inspection?.concord).toBeUndefined();
  expect(doc.source).not.toContain("My private title");
});

test("proof tampering retains untrusted source positions, with no verified head, IDs or partial-verification counts", async () => {
  const source = new TextDecoder().decode(ledgerBytes);
  const signature = JSON.parse(source).commits.at(-1).proof.signature;
  const doc = await inspectDocument(
    encode(source.replace(signature, `${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`)),
  );
  expect(doc.inspection?.verification).toMatchObject({
    integrity: "invalid",
    head: null,
    documentId: null,
    checkedCommits: null,
    checkedEntries: null,
  });
  expect(doc.inspection?.verification.findings[0]).toContain("invalid proof");
  expect(doc.inspection?.history).toHaveLength(2);
  expect(doc.inspection?.snapshot.entries[0]?.id).toBe("record:2:1");
});

test("duplicate keys, whitespace and rewritten JSON cannot be normalized into verified history", async () => {
  const source = new TextDecoder().decode(ledgerBytes);
  for (const altered of [
    '{"format":"ledger",' + source.slice(1),
    source + "\n",
    JSON.stringify(JSON.parse(source), null, 2),
  ]) {
    const doc = await inspectDocument(encode(altered));
    expect(doc.parsed.ok).toBe(true);
    expect(doc.inspection?.verification.integrity).toBe("invalid");
    expect(doc.inspection?.verification.findings[0]).toContain("canonical");
    expect(doc.source).toBe(altered);
  }
});

test.each([2, 4, 5, 999])(
  "unsupported Ledger version %s stays separate from failed verification",
  async (version) => {
    const parsed = JSON.parse(new TextDecoder().decode(ledgerBytes));
    parsed.version = version;
    const doc = await inspectDocument(encode(JSON.stringify(parsed)));
    expect(doc.inspection?.verification.integrity).toBe("unsupported");
    expect(doc.inspection?.history).toHaveLength(0);
  },
);

test.each([
  '{"commits":[null,4,{"body":{"entries":[null,{"kind":7}]} }],"format":"ledger","version":6}',
  '{"commits":"bad","format":"ledger","version":6}',
])("malformed Ledger records stay safely inspectable: %s", async (source) => {
  const doc = await inspectDocument(encode(source));
  expect(doc.inspection?.verification.integrity).toBe("invalid");
  expect(doc.source).toBe(source);
});

test.each([
  "null",
  '[1.25, "plain JSON", true]',
  '{"__proto__":{"polluted":true},"html":"<script>bad()</script>"}',
  '{"value":9007199254740993,"value":1e400}',
  '{"format":"concord-ledger","version":"1"}',
])(
  "generic and retired JSON remains inspectable without verification claims: %s",
  async (source) => {
    const doc = await inspectDocument(encode(source));
    expect(doc.parsed.ok).toBe(true);
    expect(doc.inspection).toBeNull();
    expect(doc.source).toBe(source);
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
  },
);

test("malformed JSON, binary and oversized inputs preserve honest failure states", async () => {
  const source = '{"unfinished":';
  const doc = await inspectDocument(encode(source));
  expect(doc.parsed.ok).toBe(false);
  expect(doc.inspection).toBeNull();
  expect(doc.source).toBe(source);
  await expect(inspectDocument(new Uint8Array([0xff, 0xfe]))).rejects.toThrow("UTF-8");
  await expect(inspectDocument(new Uint8Array(MAX_FILE_BYTES + 1))).rejects.toThrow("16 MiB");
});
