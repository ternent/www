import { transformPassphrase, type PassphraseRequest } from "./passphrase";

self.onmessage = async ({ data }: MessageEvent<PassphraseRequest>) => {
  try {
    self.postMessage({ value: await transformPassphrase(data) });
  } catch (cause) {
    self.postMessage({
      error: cause instanceof Error ? cause.message : "Identity encryption failed.",
    });
  }
};
