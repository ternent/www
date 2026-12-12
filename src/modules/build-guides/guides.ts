import { packageVersions } from "../../app/config/packages";
import notesCode from "./examples/notes.ts?raw";
import inspectorCode from "./examples/inspector.ts?raw";
import sealCode from "./examples/seal.ts?raw";
import identityCode from "./examples/identity.ts?raw";

type PackageName = keyof typeof packageVersions;
const packages = {
  concord: { name: "Concord", role: "Documents, permissions and replay" },
  identity: { name: "Identity", role: "Signing and encryption keys" },
  ledger: { name: "Ledger", role: "Signed history and verification" },
  seal: { name: "Seal", role: "Detached content proofs" },
  armour: { name: "Armour", role: "Encryption and decryption" },
};
function reference(key: PackageName) {
  const version = packageVersions[key];
  return {
    ...packages[key],
    library: key,
    package: `@ternent/${key}`,
    version,
    api: `https://cdn.jsdelivr.net/npm/@ternent/${key}@${version}/llms.txt`,
  };
}

export type BuildGuide = {
  title: string;
  description: string;
  filename: string;
  code: string;
  packages: ReturnType<typeof reference>[];
  source: string;
  context?: string;
  instructions: string;
  checks: string[];
};

export const buildGuides = {
  notes: {
    title: "Build a private note",
    description: "Write one encrypted note and reopen its signed history.",
    filename: "private-note.ts",
    code: notesCode,
    packages: [reference("concord"), reference("identity")],
    source: "src/modules/examples/session.ts",
    context:
      "Concord uses Ledger v6 with ML-DSA-65 signatures and Armour with hybrid ML-KEM-768 + X25519 encryption. This example calls Concord and Identity directly.",
    instructions:
      "Build a small browser notes app. Start with one private note, then add a note list and reader controls. Use a synchronous deterministic model that validates the recorded event version, type, payload and allowed author IDs. Decryption access does not grant application writing authority. Create identities in memory, create a hybrid permission for private notes, explicitly select it when staging encrypted events, then commit. Supply the full publicIdentity bundle for a first grant; Concord publishes it in signed history and resolves later grants locally. Reopen original exported bytes with the same model and reader. Show unreadable batches as locked: their contents and note counts are unknown. Document exports contain committed history, not unfinished drafts or private identity backups. Storage, synchronization and conflict resolution belong to the application.",
    checks: [
      "The intended reader reconstructs the committed note after reopening the export.",
      "A reader without the permission key reports unreadable batches without invented note contents.",
      "Tampered history cannot produce trusted application state.",
      "Staged edits remain out of committed exports.",
      "The model enforces authoring rules independently of disabled UI controls.",
    ],
  },
  inspector: {
    title: "Inspect signed history",
    description: "Verify original file bytes before presenting trusted history.",
    filename: "inspect-file.ts",
    code: inspectorCode,
    packages: [reference("ledger")],
    source: "src/modules/inspector/document.ts",
    instructions:
      "Build a read-only browser document inspector. Read a local UTF-8 JSON file in memory with a 16 MiB limit. Verify original exported bytes with openLedger; do not parse and reserialize before verification. Use Ledger v6. Present commit and entry records from the verified History, whose proof signers are complete descriptors even when stored proofs reference an earlier signer by ID. Keep original stored records distinct from verified interpretation. Arbitrary JSON, malformed input, unsupported formats and invalid signed history need distinct states with original source available. Treat failed records as untrusted evidence with source locations, never verified IDs. Do not execute code or load an application model from the file. Keep history integrity and application replay separate. The minimal example verifies Ledger history; add generic JSON browsing as a separate presentation path.",
    checks: [
      "An original Ledger export verifies without byte normalization.",
      "Tampered history fails verification and exposes no trusted application state.",
      "Oversized input is rejected before reading it.",
      "Unknown formats retain their source without claiming successful verification.",
    ],
  },
  seal: {
    title: "Verify content with a proof",
    description: "Check file content against the same detached signature.",
    filename: "verify-content.ts",
    code: sealCode,
    packages: [reference("seal"), reference("identity")],
    source: "src/modules/examples/seal-proof.ts",
    instructions:
      "Build a browser example that signs initial content once with a disposable local identity, then verifies edits against the same ML-DSA-65 Seal v4 proof. Use createSealHash, createSealProof and verifySealProof. Clear the displayed result whenever the content changes. Report hashMatch and signatureValid separately; content edits must not create another proof. A valid signature identifies a key, not a trusted person: establish the expected signer separately. Keep content and proof in memory, with a restore-original action. This is detached content proof verification; Ledger history verification is a different operation.",
    checks: [
      "Original content passes both checks.",
      "Changed content fails hashMatch while the original proof signature remains valid.",
      "Editing or restoring clears the previous result without re-signing.",
      "Signer trust is never inferred from signature validity.",
    ],
  },
  identity: {
    title: "Create a portable identity",
    description: "Recover the same signing identity and check its signature.",
    filename: "create-identity.ts",
    code: identityCode,
    packages: [reference("identity"), reference("armour")],
    source: "src/modules/demo-identity/runtime/identity.ts",
    context:
      "The minimal example uses Identity for keys, signatures and recovery. The full demo uses Armour to encrypt its saved backup. Storage and authenticator checks belong to the application.",
    instructions:
      "Build a local identity flow using createMnemonicIdentity, recoverIdentity and verify. Create and recover 24-word phrases only, without a word-count option, and require an offline-save acknowledgement. Identity uses ML-DSA-65 signatures and hybrid ML-KEM-768 + X25519 encryption. Preserve its version 5 private backup through export and restoreIdentity; display its public identity ID. Explain that anyone holding the phrase can recover the identity. Pass the library Identity directly to signing and encryption consumers. Keep private backups and recovery words out of documents, URLs and logs. A persistent browser copy needs application-owned encryption and password handling; Identity does not implement storage, accounts or two-factor checks. Armour encrypts backups with age’s scrypt passphrase mode; run this work in a browser worker. The minimal example demonstrates recovery and signature verification, not the complete persistence flow.",
    checks: [
      "A 24-word phrase recovers the same public identity ID.",
      "Its public identity verifies the original signature.",
      "Invalid words and incorrect credentials retain the form and show a useful error.",
      "Public document exports contain no recovery phrase or private backup.",
    ],
  },
} satisfies Record<string, BuildGuide>;

export function installCommand(guide: BuildGuide): string {
  return `pnpm add --save-exact ${guide.packages.map((pkg) => `${pkg.package}@${pkg.version}`).join(" ")}`;
}

export function buildBrief(guide: BuildGuide): string {
  return `${guide.title}\n\nUse these exact published packages:\n${guide.packages.map((pkg) => `${pkg.package}@${pkg.version}`).join("\n")}\n\nRead the matching API references before writing the integration:\n${guide.packages.map((pkg) => pkg.api).join("\n")}\n\n${guide.instructions}\n\nAcceptance checks:\n${guide.checks.map((check) => `- ${check}`).join("\n")}`;
}
