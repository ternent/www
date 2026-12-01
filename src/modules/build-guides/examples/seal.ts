import { createIdentity } from "@ternent/identity";
import { createSealHash, createSealProof, verifySealProof } from "@ternent/seal";

const signer = await createIdentity();
const content = new TextEncoder().encode("Check these exact bytes.");
export const proof = await createSealProof({
  signer,
  subject: { hash: await createSealHash(content) },
});

export const original = await verifySealProof(proof, content);
export const edited = await verifySealProof(proof, new TextEncoder().encode("Changed."));
