import { expect, test } from "vite-plus/test";
import { loadNotesInspection } from "../../modules/examples/inspection-preset";
import { inspectDocument } from "../../modules/inspector/document";

test("semantic preset focus resolves fresh encrypted batch IDs without transferring reader context", async () => {
  const first = await loadNotesInspection();
  const second = await loadNotesInspection();
  const document = await inspectDocument(first.bytes, first.name);
  expect(document.inspection?.verification.integrity).toBe("valid");
  expect(first.entryId).toBe(first.focusEntries?.["encrypted-payload"]);
  expect(
    document.inspection?.snapshot.entries.find((item) => item.id === first.entryId)?.payload,
  ).toHaveProperty("ciphertext");
  expect(document.source).not.toContain("The quiet notebook");
  expect(first.context).toBeUndefined();
  expect(second.entryId).not.toBe(first.entryId);
  expect(document.inspection?.concord).toBeUndefined();
});
