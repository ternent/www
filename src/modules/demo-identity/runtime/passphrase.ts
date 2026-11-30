import { encrypt, decrypt } from "@ternent/armour";
import { armor } from "age-encryption";

export type PassphraseRequest = {
  operation: "encrypt" | "decrypt";
  input: string;
  passphrase: string;
};

export async function transformPassphrase({
  operation,
  input,
  passphrase,
}: PassphraseRequest): Promise<string> {
  if (input.length > 1024 * 1024) throw new Error("Identity backup is larger than 1 MiB.");
  if (operation === "encrypt")
    return armor.encode(await encrypt(new TextEncoder().encode(input), { passphrase }));
  return new TextDecoder("utf-8", { fatal: true }).decode(
    await decrypt(armor.decode(input), { passphrase }),
  );
}

export async function runPassphrase(request: PassphraseRequest): Promise<string> {
  if (typeof window === "undefined") return transformPassphrase(request);
  if (typeof Worker === "undefined")
    throw new Error("This browser cannot run the identity encryption worker.");
  const worker = new Worker(new URL("./passphrase.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<string>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<{ value?: string; error?: string }>) => {
        if (typeof data.value === "string") resolve(data.value);
        else reject(new Error(data.error ?? "Identity encryption failed."));
      };
      worker.onerror = () => reject(new Error("Identity encryption worker failed."));
      worker.postMessage(request);
    });
  } finally {
    worker.terminate();
  }
}
