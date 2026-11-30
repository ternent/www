import { createIdentity } from "@ternent/identity";
import { createSealHash, createSealProof } from "@ternent/seal";

export const originalContent = "A file you can verify without asking its author.\n";
export async function createProofExample() {
  const signer = await createIdentity();
  return createSealProof({
    signer,
    subject: { hash: await createSealHash(new TextEncoder().encode(originalContent)) },
  });
}
