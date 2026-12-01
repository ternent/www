import { createMnemonicIdentity, recoverIdentity, verify } from "@ternent/identity";

const { identity, mnemonic } = await createMnemonicIdentity({ words: 12 });
const recovered = await recoverIdentity(mnemonic);
const message = new TextEncoder().encode("A message from my app.");
const signature = await identity.sign(message);

export const sameIdentity = recovered.publicIdentity.id === identity.publicIdentity.id;
export const signatureValid = await verify(recovered.publicIdentity, message, signature);
