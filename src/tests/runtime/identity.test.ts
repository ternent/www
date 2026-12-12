import { expect, test } from "vite-plus/test";
import {
  createIdentityService,
  DEFAULT_ENCRYPTED_IDENTITY_STORAGE_KEY,
} from "../../modules/demo-identity/runtime/identity";
import { restoreIdentity, verify } from "@ternent/identity";
import { verifyTotpCode } from "../../modules/demo-identity/runtime/totp";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

test("published Identity and Armour preserve encrypted local identity create, lock, reopen and mnemonic recovery", async () => {
  const storage = memoryStorage();
  const session = memoryStorage();
  const service = createIdentityService({ storage, sessionStorage: session });
  const draft = await service.createOnboardingDraft();
  expect(draft.mnemonic.split(" ")).toHaveLength(24);
  expect(draft.identity).toMatchObject({ version: "5", algorithm: "ML-DSA-65" });
  expect(Buffer.from(draft.identity.publicKey, "base64url")).toHaveLength(1952);
  expect(Buffer.from(draft.identity.encryptionPublicKey, "base64url")).toHaveLength(1216);
  const password = "only-a-generated-test-identity";
  const created = await service.completeOnboarding({
    draft,
    password,
    confirmPassword: password,
    mnemonicConfirmed: true,
    mfaEnabled: false,
  });
  const saved = storage.getItem(DEFAULT_ENCRYPTED_IDENTITY_STORAGE_KEY)!;
  expect(JSON.parse(saved).encryption.algorithm).toBe("age");
  expect(saved).not.toContain(draft.mnemonic);
  expect(saved).not.toContain(draft.identity.material.seed);
  expect(session.getItem("solid/v2/concord/identity/unlocked/session/v1")).toBeNull();
  await service.lock();
  await expect(service.unlockWithPassword({ password: "incorrect-password" })).rejects.toThrow();
  const reopened = createIdentityService({ storage });
  expect((await reopened.unlockWithPassword({ password })).identityId).toBe(created.identityId);

  expect(storage.getItem(DEFAULT_ENCRYPTED_IDENTITY_STORAGE_KEY)).toBe(saved);

  const recovered = await createIdentityService({ storage: memoryStorage() }).recoverFromMnemonic({
    mnemonic: draft.mnemonic,
    password,
    confirmPassword: password,
    mfaEnabled: false,
  });
  expect(recovered.identityId).toBe(created.identityId);
  const original = await restoreIdentity(JSON.stringify(created.identity));
  const restored = await restoreIdentity(JSON.stringify(recovered.identity));
  expect(created.identityId).toBe(original.publicIdentity.id);
  const message = new TextEncoder().encode("Recovered post-quantum signer");
  const signature = await original.sign(message);
  expect(signature).toHaveLength(3309);
  expect(await verify(restored.publicIdentity, message, signature)).toBe(true);
}, 30_000);

test("authenticator HMAC matches the RFC 6238 SHA-1 reference truncated to six digits", async () => {
  const input = {
    secretBase32: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    timeMs: 59_000,
    window: 0,
    policy: { issuer: "Reference", accountName: "test", digits: 6 as const, period: 30 as const },
  };
  expect(await verifyTotpCode({ ...input, code: "287082" })).toBe(true);
  expect(await verifyTotpCode({ ...input, code: "000000" })).toBe(false);
});

test("12-word recovery is rejected without saving or unlocking an identity", async () => {
  const storage = memoryStorage();
  const service = createIdentityService({ storage });
  await expect(
    service.recoverFromMnemonic({
      mnemonic: "abandon ".repeat(11) + "about",
      password: "generated-test-password",
      confirmPassword: "generated-test-password",
      mfaEnabled: false,
    }),
  ).rejects.toThrow("24-word");
  expect(storage.getItem(DEFAULT_ENCRYPTED_IDENTITY_STORAGE_KEY)).toBeNull();
  await expect(service.ensureUnlocked()).rejects.toThrow("locked");
});

test("a backup with a mismatched hybrid public key cannot unlock", async () => {
  const draft = await createIdentityService().createOnboardingDraft();
  const service = createIdentityService({
    identity: { ...draft.identity, encryptionPublicKey: "A".repeat(1622) },
  });
  await expect(service.ensureUnlocked()).rejects.toThrow("public key does not match");
});
