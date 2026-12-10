<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import HelpTip from "@/components/HelpTip.vue";
import { useDemoIdentityApi } from "@/modules/demo-identity";
import {
  buildQrDataUri,
  createOtpAuthUri,
  shortIdentityKey,
  toDidKeyFromPublicKey,
  type IdentityOnboardingDraft,
  type StoredIdentitySummary,
} from "@/modules/demo-identity/runtime";

const props = withDefaults(
  defineProps<{
    routeMode?: "create" | "recover" | "login";
  }>(),
  {
    routeMode: "create",
  },
);

const appApi = useDemoIdentityApi();
const isBrowser = typeof window !== "undefined";

const dialogOpen = ref(false);
const summary = ref<StoredIdentitySummary | null>(null);
const draft = ref<IdentityOnboardingDraft | null>(null);
const creatingDraft = ref(false);
const submitting = ref(false);
const emit = defineEmits<{ busy: [busy: boolean] }>();
onBeforeUnmount(() => emit("busy", false));
watch(
  () => creatingDraft.value || submitting.value,
  (busy) => emit("busy", busy),
  { immediate: true },
);
const error = ref<string | null>(null);
const mode = ref<"unlock" | "create" | "recover">("unlock");

const step = ref<1 | 2>(1);
const mnemonicConfirmed = ref(false);
const password = ref("");
const confirmPassword = ref("");
const mfaEnabled = ref(true);
const totpCode = ref("");

const unlockPassword = ref("");
const unlockTotpCode = ref("");
const recoverMnemonic = ref("");
const recoverPassword = ref("");
const recoverConfirmPassword = ref("");
const recoverMfaEnabled = ref(false);
const recoverTotpSecretBase32 = ref("");
const recoverTotpCode = ref("");

const isUnlocked = computed(
  () => appApi.status.value === "ready" && appApi.identity.activeIdentity.value !== null,
);
const hasStoredIdentity = computed(() => summary.value !== null);
const showUnlockMfaField = computed(() => Boolean(summary.value?.mfaEnabled));
const unlockIdentityKey = computed(() => {
  if (!summary.value) {
    return "invalid-identity";
  }

  try {
    return toDidKeyFromPublicKey(summary.value.publicKey);
  } catch {
    return summary.value.publicKey;
  }
});
const unlockIdentityText = computed(() =>
  summary.value ? shortIdentityKey(unlockIdentityKey.value) : "",
);
const draftWords = computed(() => draft.value?.mnemonic.split(" ") ?? []);
const createTotpSecretDisplay = computed(() => {
  if (!draft.value) {
    return "";
  }
  const raw = draft.value.mfa.totpSecretBase32.replace(/\s+/g, "").toUpperCase();
  const groups = raw.match(/.{1,4}/g);
  return groups ? groups.join(" - ") : raw;
});
const createTotpQrDataUri = computed<string | null>(() => {
  if (!mfaEnabled.value || !draft.value) {
    return null;
  }
  try {
    return buildQrDataUri({
      value: draft.value.mfa.totpAuthUri,
      errorCorrection: "M",
      quietZoneModules: 4,
      pixelSize: 6,
    });
  } catch {
    return null;
  }
});
const recoverTotpQrDataUri = computed<string | null>(() => {
  if (!recoverMfaEnabled.value) {
    return null;
  }
  const secret = String(recoverTotpSecretBase32.value || "").trim();
  if (!secret) {
    return null;
  }
  try {
    const uri = createOtpAuthUri({
      secretBase32: secret,
      policy: {
        issuer: "Concord",
        accountName: "Recovered Identity@local",
        digits: 6,
        period: 30,
      },
    });
    return buildQrDataUri({
      value: uri,
      errorCorrection: "M",
      quietZoneModules: 4,
      pixelSize: 6,
    });
  } catch {
    return null;
  }
});

const canCreate = computed(() => {
  if (!draft.value) {
    return false;
  }
  if (!mnemonicConfirmed.value) {
    return false;
  }
  if (!password.value || !confirmPassword.value) {
    return false;
  }
  if (mfaEnabled.value && !totpCode.value) {
    return false;
  }
  return true;
});

function formatWordIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function refreshSummary(): void {
  summary.value = appApi.identity.getStoredIdentitySummary();
}

function resetCreateFields(): void {
  step.value = 1;
  mnemonicConfirmed.value = false;
  password.value = "";
  confirmPassword.value = "";
  mfaEnabled.value = true;
  totpCode.value = "";
}

function resetRecoveryFields(): void {
  recoverMnemonic.value = "";
  recoverPassword.value = "";
  recoverConfirmPassword.value = "";
  recoverMfaEnabled.value = false;
  recoverTotpSecretBase32.value = "";
  recoverTotpCode.value = "";
}

async function ensureDraft(force = false): Promise<void> {
  if (creatingDraft.value || (!force && draft.value)) {
    return;
  }

  creatingDraft.value = true;
  error.value = null;

  try {
    draft.value = await appApi.identity.createOnboardingDraft();
    resetCreateFields();
  } catch (nextError) {
    error.value = nextError instanceof Error ? nextError.message : String(nextError);
  } finally {
    creatingDraft.value = false;
  }
}

async function regenerateDraft(): Promise<void> {
  await ensureDraft(true);
}

async function copyMnemonic(): Promise<void> {
  if (!draft.value) {
    return;
  }
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return;
  }

  try {
    await navigator.clipboard.writeText(draft.value.mnemonic);
  } catch {
    // Keep copy failure non-fatal.
  }
}

async function copyCreateTotpSecret(): Promise<void> {
  if (!draft.value) {
    return;
  }
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return;
  }

  try {
    await navigator.clipboard.writeText(draft.value.mfa.totpSecretBase32);
  } catch {
    // Keep copy failure non-fatal.
  }
}

async function unlockIdentity(): Promise<void> {
  if (submitting.value) {
    return;
  }

  submitting.value = true;
  error.value = null;

  try {
    await appApi.identity.unlockWithPassword({
      password: unlockPassword.value,
      totpCode: unlockTotpCode.value || undefined,
    });
    unlockPassword.value = "";
    unlockTotpCode.value = "";
    refreshSummary();
  } catch (nextError) {
    error.value = nextError instanceof Error ? nextError.message : String(nextError);
  } finally {
    submitting.value = false;
  }
}

async function createIdentity(): Promise<void> {
  if (!draft.value || submitting.value) {
    return;
  }

  submitting.value = true;
  error.value = null;

  try {
    await appApi.identity.completeOnboarding({
      draft: draft.value,
      password: password.value,
      confirmPassword: confirmPassword.value,
      mnemonicConfirmed: mnemonicConfirmed.value,
      mfaEnabled: mfaEnabled.value,
      totpCode: mfaEnabled.value ? totpCode.value : undefined,
    });
    refreshSummary();
  } catch (nextError) {
    error.value = nextError instanceof Error ? nextError.message : String(nextError);
  } finally {
    submitting.value = false;
  }
}

async function recoverIdentity(): Promise<void> {
  if (submitting.value) {
    return;
  }

  submitting.value = true;
  error.value = null;

  try {
    await appApi.identity.recoverFromMnemonic({
      mnemonic: recoverMnemonic.value,
      password: recoverPassword.value,
      confirmPassword: recoverConfirmPassword.value,
      mfaEnabled: recoverMfaEnabled.value,
      totpSecretBase32: recoverMfaEnabled.value ? recoverTotpSecretBase32.value : undefined,
      totpCode: recoverMfaEnabled.value ? recoverTotpCode.value : undefined,
    });
    refreshSummary();
  } catch (nextError) {
    error.value = nextError instanceof Error ? nextError.message : String(nextError);
  } finally {
    submitting.value = false;
  }
}

async function startCreateMode(): Promise<void> {
  mode.value = "create";
  error.value = null;
  await ensureDraft();
}

function startRecoverMode(): void {
  mode.value = "recover";
  error.value = null;
  resetRecoveryFields();
}

function startUnlockMode(): void {
  mode.value = "unlock";
  error.value = null;
}

async function applyRouteMode(nextMode: "create" | "recover" | "login"): Promise<void> {
  if (nextMode === "recover") {
    startRecoverMode();
    return;
  }

  if (nextMode === "login") {
    startUnlockMode();
    return;
  }

  await startCreateMode();
}

watch(
  isUnlocked,
  async (nextUnlocked) => {
    dialogOpen.value = !nextUnlocked;

    if (!nextUnlocked) {
      refreshSummary();
      error.value = null;
      mode.value = summary.value ? "unlock" : "create";
      if (isBrowser && !summary.value) {
        await ensureDraft();
      }
    }
  },
  { immediate: true },
);

watch(
  () => props.routeMode,
  async (nextMode) => {
    dialogOpen.value = !isUnlocked.value;
    await applyRouteMode(nextMode);
  },
  { immediate: true },
);

onMounted(async () => {
  refreshSummary();
  dialogOpen.value = !isUnlocked.value;
  await applyRouteMode(props.routeMode);
});
</script>

<template>
  <section
    v-if="dialogOpen"
    class="identity-flow"
    aria-label="Local identity"
    :aria-busy="creatingDraft || submitting"
  >
    <div data-test="identity-global-dialog">
      <template v-if="hasStoredIdentity && summary && mode === 'unlock'">
        <header class="identity-heading">
          <h2>Unlock your identity</h2>
          <p>Open the encrypted copy on this device.</p>
        </header>
        <div class="identity-panel identity-handle" data-test="identity-dialog-unlock-handle">
          <strong>{{ summary.label }}</strong
          ><code :title="unlockIdentityKey">{{ unlockIdentityText }}</code>
        </div>
        <form class="identity-form" @submit.prevent="unlockIdentity">
          <input
            type="text"
            name="username"
            autocomplete="username"
            :value="summary.label"
            readonly
            class="sr-only"
            tabindex="-1"
          />
          <fieldset :disabled="submitting">
            <label for="identity-unlock-password"
              >Password<input
                id="identity-unlock-password"
                v-model="unlockPassword"
                name="password"
                type="password"
                autocomplete="current-password"
                class="identity-input"
                data-test="identity-dialog-unlock-password"
                required /></label
            ><label v-if="showUnlockMfaField" for="identity-unlock-totp"
              >Authenticator code
              <HelpTip label="About authenticator codes"
                >Enter the current 6-digit code from your authenticator app.</HelpTip
              ><input
                id="identity-unlock-totp"
                v-model="unlockTotpCode"
                type="text"
                name="otp"
                inputmode="numeric"
                maxlength="6"
                autocomplete="one-time-code"
                placeholder="6-digit code"
                class="identity-input"
                data-test="identity-dialog-unlock-totp"
                required
            /></label>
            <div class="identity-actions">
              <button
                class="button primary"
                type="submit"
                :aria-busy="submitting"
                data-test="identity-dialog-unlock-submit"
              >
                {{ submitting ? "Unlocking…" : "Unlock identity" }}
              </button>
            </div>
          </fieldset>
        </form>
      </template>
      <template v-else-if="mode === 'recover'">
        <header class="identity-heading">
          <h2>Recover your identity</h2>
          <p>Restore it with your recovery phrase.</p>
        </header>
        <form class="identity-form" @submit.prevent="recoverIdentity">
          <input
            type="text"
            name="username"
            autocomplete="username"
            value="local-identity-recovery"
            readonly
            class="sr-only"
            tabindex="-1"
          />
          <fieldset :disabled="submitting">
            <label for="identity-recover-phrase"
              >Recovery phrase
              <HelpTip label="About recovery phrases"
                >Use the words in their original order. Recovery protects the restored local copy
                with your new password.</HelpTip
              ><textarea
                id="identity-recover-phrase"
                v-model="recoverMnemonic"
                name="recovery-mnemonic"
                rows="3"
                autocomplete="off"
                spellcheck="false"
                placeholder="12 or 24 words, separated by spaces"
                class="identity-input"
                data-test="identity-dialog-recover-mnemonic"
                required
              ></textarea>
            </label>
            <div class="identity-passwords">
              <label for="identity-recover-password"
                >New password<input
                  id="identity-recover-password"
                  v-model="recoverPassword"
                  type="password"
                  name="new-password"
                  autocomplete="new-password"
                  placeholder="At least 8 characters"
                  class="identity-input"
                  data-test="identity-dialog-recover-password"
                  required /></label
              ><label for="identity-recover-password-confirm"
                >Confirm password<input
                  id="identity-recover-password-confirm"
                  v-model="recoverConfirmPassword"
                  type="password"
                  name="new-password-confirm"
                  autocomplete="new-password"
                  class="identity-input"
                  data-test="identity-dialog-recover-password-confirm"
                  required
              /></label>
            </div>
            <section class="identity-auth">
              <label class="identity-checkbox"
                ><input
                  v-model="recoverMfaEnabled"
                  type="checkbox"
                  data-test="identity-dialog-recover-mfa-enabled"
                /><span>Use an authenticator</span></label
              ><template v-if="recoverMfaEnabled"
                ><label for="identity-recover-secret"
                  >Authenticator secret<input
                    id="identity-recover-secret"
                    v-model="recoverTotpSecretBase32"
                    name="recover-totp-secret"
                    autocomplete="off"
                    placeholder="Base32 secret"
                    class="identity-input"
                    data-test="identity-dialog-recover-totp-secret"
                    required /></label
                ><img
                  v-if="recoverTotpQrDataUri"
                  :src="recoverTotpQrDataUri"
                  alt="Recovery authenticator QR code"
                  class="identity-qr"
                  data-test="identity-dialog-recover-totp-qr" /><label for="identity-recover-code"
                  >Authenticator code<input
                    id="identity-recover-code"
                    v-model="recoverTotpCode"
                    type="text"
                    name="otp"
                    inputmode="numeric"
                    maxlength="6"
                    autocomplete="one-time-code"
                    placeholder="6-digit code"
                    class="identity-input"
                    data-test="identity-dialog-recover-totp-code"
                    required /></label
              ></template>
            </section>
            <div class="identity-actions">
              <button
                type="submit"
                class="button primary"
                :aria-busy="submitting"
                data-test="identity-dialog-recover-submit"
              >
                {{ submitting ? "Recovering…" : "Recover identity" }}
              </button>
            </div>
          </fieldset>
        </form>
      </template>
      <template v-else>
        <div v-if="creatingDraft || !draft" class="loading-state">
          <h2>{{ error ? "Couldn’t prepare your identity" : "Preparing your identity" }}</h2>
          <p v-if="!error" role="status">Creating a recovery phrase locally.</p>
          <button
            v-if="error"
            class="button primary"
            :disabled="creatingDraft"
            @click="ensureDraft(true)"
          >
            Try again
          </button>
        </div>
        <template v-else
          ><div class="identity-steps" aria-label="Create identity steps">
            <span :aria-current="step === 1 ? 'step' : undefined">1 · Save phrase</span
            ><span aria-hidden="true">→</span
            ><span :aria-current="step === 2 ? 'step' : undefined">2 · Protect identity</span>
          </div>
          <section v-if="step === 1" class="identity-phrase">
            <div class="identity-phrase-main">
              <header class="identity-heading">
                <h2>Save your recovery phrase</h2>
                <p>Keep a copy offline.</p>
              </header>
              <p class="identity-warning">Anyone with this phrase can recover your identity.</p>
              <div class="identity-phrase-heading">
                <span class="small muted">{{ draftWords.length }} words</span
                ><HelpTip label="About the recovery phrase"
                  >The phrase restores the same identity. The password only protects the copy in
                  this browser.</HelpTip
                >
              </div>
              <ol class="identity-words">
                <li v-for="(word, index) in draftWords" :key="`${index}-${word}`">
                  <span>{{ formatWordIndex(index) }}</span><strong>{{ word }}</strong>
                </li>
              </ol>
              <div class="identity-phrase-actions">
                <button class="text-button" type="button" @click="copyMnemonic">Copy phrase</button
                ><button
                  class="text-button"
                  type="button"
                  :disabled="submitting"
                  @click="regenerateDraft"
                >
                  Regenerate
                </button>
              </div>
            </div>
            <aside class="identity-phrase-confirmation">
              <label class="identity-checkbox"
                ><input
                  v-model="mnemonicConfirmed"
                  type="checkbox"
                  data-test="identity-dialog-mnemonic-confirmed"
                /><span>I’ve saved my phrase offline.</span></label
              >
              <div class="identity-actions">
                <button
                  class="button primary"
                  type="button"
                  :disabled="!mnemonicConfirmed"
                  @click="step = 2"
                >
                  Continue →
                </button>
              </div>
            </aside>
          </section>
          <form v-else class="identity-form" @submit.prevent="createIdentity">
            <input
              type="text"
              name="username"
              autocomplete="username"
              value="local-identity-onboarding"
              readonly
              class="sr-only"
              tabindex="-1"
            />
            <header class="identity-heading">
              <h2>Protect your local copy</h2>
              <p>Your password encrypts it in this browser.</p>
            </header>
            <fieldset :disabled="submitting">
              <div class="identity-passwords">
                <label for="identity-create-password"
                  >Password<input
                    id="identity-create-password"
                    v-model="password"
                    name="new-password"
                    type="password"
                    autocomplete="new-password"
                    placeholder="At least 8 characters"
                    class="identity-input"
                    data-test="identity-dialog-password"
                    required /></label
                ><label for="identity-create-password-confirm"
                  >Confirm password<input
                    id="identity-create-password-confirm"
                    v-model="confirmPassword"
                    name="new-password-confirm"
                    type="password"
                    autocomplete="new-password"
                    class="identity-input"
                    data-test="identity-dialog-password-confirm"
                    required
                /></label>
              </div>
              <section class="identity-auth">
                <div class="identity-auth-heading">
                  <label class="identity-checkbox"
                    ><input
                      v-model="mfaEnabled"
                      type="checkbox"
                      data-test="identity-dialog-mfa-enabled"
                    /><span>Use an authenticator</span></label
                  ><span class="small muted"
                    >Recommended
                    <HelpTip label="About authenticator verification"
                      >Require a current 6-digit code when unlocking the encrypted browser
                      copy.</HelpTip
                    ></span
                  >
                </div>
                <template v-if="mfaEnabled"
                  ><div class="identity-qr-row">
                    <img
                      v-if="createTotpQrDataUri"
                      :src="createTotpQrDataUri"
                      alt="Authenticator QR code"
                      class="identity-qr"
                      data-test="identity-dialog-totp-qr"
                    />
                    <div>
                      <p>Scan with your authenticator app.</p>
                      <details class="identity-secret">
                        <summary>Enter a secret instead</summary>
                        <code data-test="identity-dialog-totp-secret">{{
                          createTotpSecretDisplay
                        }}</code
                        ><button class="text-button" type="button" @click="copyCreateTotpSecret">
                          Copy secret
                        </button>
                      </details>
                    </div>
                  </div>
                  <label for="identity-create-code"
                    >Authenticator code<input
                      id="identity-create-code"
                      v-model="totpCode"
                      type="text"
                      name="otp"
                      inputmode="numeric"
                      maxlength="6"
                      autocomplete="one-time-code"
                      placeholder="6-digit code"
                      class="identity-input"
                      data-test="identity-dialog-totp-code"
                      required /></label
                ></template>
              </section>
              <div class="identity-actions split">
                <button class="button subtle" type="button" @click="step = 1">Back</button
                ><button
                  class="button primary"
                  type="submit"
                  :aria-busy="submitting"
                  :disabled="!canCreate"
                  data-test="identity-dialog-create-submit"
                >
                  {{ submitting ? "Creating…" : "Create identity" }}
                </button>
              </div>
            </fieldset>
          </form>
        </template>
      </template>
      <p v-if="error" class="identity-error" role="alert" data-test="identity-dialog-error">
        {{ error }}
      </p>
    </div>
  </section>
</template>
