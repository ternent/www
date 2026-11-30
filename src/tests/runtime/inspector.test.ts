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
  const doc = await inspectDocument(encode(source.replace(signature, "A".repeat(86))));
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

test("unsupported Ledger versions stay separate from failed verification", async () => {
  const parsed = JSON.parse(new TextDecoder().decode(ledgerBytes));
  parsed.version = 999;
  const doc = await inspectDocument(encode(JSON.stringify(parsed)));
  expect(doc.inspection?.verification.integrity).toBe("unsupported");
  expect(doc.inspection?.history).toHaveLength(0);
});

test.each([
  '{"commits":[null,4,{"body":{"entries":[null,{"kind":7}]} }],"format":"ledger","version":2}',
  '{"commits":"bad","format":"ledger","version":2}',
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
