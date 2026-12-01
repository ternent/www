import { openLedger } from "@ternent/ledger";

export async function inspectFile(file: File) {
  const maxBytes = 16 * 1024 * 1024;
  if (file.size > maxBytes) throw new RangeError("Choose a file up to 16 MiB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  return openLedger(bytes, { maxBytes });
}
