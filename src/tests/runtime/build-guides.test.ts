import { expect, test, vi } from "vite-plus/test";
import { createIdentity } from "@ternent/identity";
import { openDocument } from "@ternent/concord";
import { openLedger } from "@ternent/ledger";
import { bytes, note, text } from "../../modules/build-guides/examples/notes";
import { inspectFile } from "../../modules/build-guides/examples/inspector";
import { original, edited } from "../../modules/build-guides/examples/seal";
import { sameIdentity, signatureValid } from "../../modules/build-guides/examples/identity";
import { buildBrief, buildGuides, installCommand } from "../../modules/build-guides/guides";
import manifest from "../../../package.json";

test("the published Notes example reopens encrypted content without revealing it to another reader", async () => {
  expect(text).toBe("A private note.");
  expect(new TextDecoder().decode(bytes)).not.toContain(text);
  const stranger = await openDocument(bytes, { model: note, identity: await createIdentity() });
  expect(stranger.state.text).toBe("");
  expect(stranger.unreadable).toBeGreaterThan(0);
});

test("the Inspector example verifies original bytes and rejects modified or unknown history", async () => {
  const history = await inspectFile(new File([new Uint8Array(bytes)], "notes.json"));
  expect(history.head).toBe((await openLedger(bytes)).head);
  await expect(
    inspectFile(new File([new Uint8Array(bytes), "\n"], "changed.json")),
  ).rejects.toThrow();
  await expect(inspectFile(new File(['{"unknown":true}'], "other.json"))).rejects.toThrow();
  const oversized = new File([], "large.json");
  const read = vi.fn();
  Object.defineProperties(oversized, {
    size: { value: 16 * 1024 * 1024 + 1 },
    arrayBuffer: { value: read },
  });
  await expect(inspectFile(oversized)).rejects.toThrow("up to 16 MiB");
  expect(read).not.toHaveBeenCalled();
});

test("the Seal example separates changed content from the unchanged proof signature", () => {
  expect(original).toMatchObject({ valid: true, hashMatch: true, signatureValid: true });
  expect(edited).toMatchObject({ valid: false, hashMatch: false, signatureValid: true });
});

test("the Identity example recovers the signer and verifies its signature", () => {
  expect(sameIdentity).toBe(true);
  expect(signatureValid).toBe(true);
});

test("all guides pin install commands and API references to the installed package baseline", () => {
  for (const guide of Object.values(buildGuides)) {
    for (const pkg of guide.packages) {
      expect(pkg.version).toBe(
        manifest.dependencies[pkg.package as keyof typeof manifest.dependencies],
      );
      expect(installCommand(guide)).toContain(`${pkg.package}@${pkg.version}`);
      expect(buildBrief(guide)).toContain(`${pkg.package}@${pkg.version}/llms.txt`);
    }
    expect(guide.code).toContain("@ternent/");
    expect(guide.code).not.toContain("console.log");
  }
});
