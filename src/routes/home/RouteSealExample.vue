<script setup lang="ts">
import { onMounted, ref, shallowRef, watch } from "vue";
import { verifySealProof, type SealProof } from "@ternent/seal";
import ToolPage from "@/components/ToolPage.vue";
import HelpTip from "@/components/HelpTip.vue";
import { buildGuides } from "@/modules/build-guides/guides";
import { createProofExample, originalContent } from "@/modules/examples/seal-proof";

const content = ref(originalContent);
const proof = shallowRef<SealProof | null>(null);
const result = shallowRef<Awaited<ReturnType<typeof verifySealProof>> | null>(null);
const busy = ref(false);
const error = ref("");
let request = 0;
watch(content, () => {
  request++;
  result.value = null;
});
async function verify() {
  if (!proof.value) return;
  const current = ++request;
  const bytes = new TextEncoder().encode(content.value);
  busy.value = true;
  error.value = "";
  result.value = null;
  try {
    const checked = await verifySealProof(proof.value, bytes);
    if (current === request) result.value = checked;
  } catch (cause) {
    if (current === request)
      error.value = cause instanceof Error ? cause.message : "Verification failed to run.";
  } finally {
    busy.value = false;
  }
}
async function start() {
  busy.value = true;
  error.value = "";
  try {
    proof.value = await createProofExample();
    await verify();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Could not create the proof.";
  } finally {
    busy.value = false;
  }
}
function restore() {
  content.value = originalContent;
  result.value = null;
}
onMounted(start);
</script>

<template>
  <ToolPage
    class="seal-example-page"
    title="Verify a signed file"
    eyebrow="Tool / Detached proof · Seal"
    description="Change the content. Check the proof."
    :guide="buildGuides.seal"
  >
    <div class="document-workbench seal-example" :aria-busy="busy">
      <header class="intro">
        <div class="document-title"><h2>example.txt</h2></div>
        <button class="button subtle" :disabled="busy || !proof" @click="restore">
          Restore original
        </button>
      </header>
      <div class="seal-body">
        <section class="document-panel seal-content-panel">
          <div class="panel-heading">
            <label for="seal-content">File content</label
            ><HelpTip label="About editing the file"
              >The original content is signed once. Editing does not create a new proof.</HelpTip
            >
          </div>
          <textarea
            id="seal-content"
            v-model="content"
            class="raw-editor"
            spellcheck="false"
            :disabled="busy"
          ></textarea>
          <div class="seal-actions">
            <button class="button primary" :disabled="busy || !proof" @click="verify">
              {{ busy ? "Checking…" : "Verify content" }}
            </button>
          </div>
        </section>
        <section
          class="seal-result"
          :class="{ failed: error || (result && !result.valid), verified: result?.valid }"
          aria-label="Verification result"
        >
          <span class="small muted seal-verification-label">Verification</span>
          <div class="seal-outcome" :role="error ? 'alert' : 'status'" aria-live="polite">
            <h2>
              {{
                busy
                  ? "Checking locally…"
                  : error
                    ? proof
                      ? "Couldn’t verify the content"
                      : "Couldn’t create the proof"
                    : result
                      ? result.valid
                        ? "Content verified"
                        : "Content does not match"
                      : "Ready to verify"
              }}
            </h2>
            <p class="muted">
              {{
                error
                  ? "Your content is still here."
                  : result
                    ? result.valid
                      ? "Matches the signed original."
                      : "The content changed. The proof did not."
                    : "Check against the original proof."
              }}
            </p>
          </div>
          <details v-if="error" class="verification-help">
            <summary>Error details</summary>
            <p>{{ error }}</p>
          </details>
          <button
            v-if="error"
            class="button subtle"
            :disabled="busy"
            @click="proof ? verify() : start()"
          >
            Try again
          </button>
          <dl class="verification-list">
            <div>
              <dt>
                Content hash
                <HelpTip label="About the content hash"
                  >Checks these exact bytes against the hash in the proof.</HelpTip
                >
              </dt>
              <dd>
                {{ result ? (result.hashMatch ? "Matches" : "Does not match") : "Not checked" }}
              </dd>
            </div>
            <div>
              <dt>
                Proof signature
                <HelpTip label="About the proof signature"
                  >Checks the ML-DSA-65 proof against its public key. Editing the content does not
                  change the proof.</HelpTip
                >
              </dt>
              <dd>{{ result ? (result.signatureValid ? "Valid" : "Invalid") : "Not checked" }}</dd>
            </div>
            <div>
              <dt>
                Signer trusted
                <HelpTip label="About signer trust"
                  >A signature identifies a key. Trusting its owner needs a separate
                  introduction.</HelpTip
                >
              </dt>
              <dd>Not established</dd>
            </div>
          </dl>
        </section>
      </div>
      <details v-if="proof" class="seal-proof">
        <summary>Portable proof <span class="small muted">· public information</span></summary>
        <pre class="code-block" tabindex="0">{{ JSON.stringify(proof, null, 2) }}</pre>
      </details>
      <footer class="status-strip">
        <span>Runs in your browser</span><span>Nothing uploaded or stored</span>
      </footer>
      <details class="seal-help demo-help">
        <summary>About this example</summary>
        <p>
          Seal verifies a file against a detached ML-DSA-65 proof over its SHA-256 hash. Ledger
          history verification is separate. A valid signature does not establish the signer’s
          identity or trustworthiness.
        </p>
      </details>
    </div>
  </ToolPage>
</template>
<style scoped>
.seal-example {
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--tool-panel-radius);
  box-shadow: var(--tool-panel-shadow);
}
.seal-example .intro {
  border-bottom: 1px solid var(--ui-border);
  border-radius: var(--tool-panel-radius) var(--tool-panel-radius) 0 0;
}
.seal-example .document-title h2 {
  font: 500 var(--tool-label-size, 12px)/1.6 var(--font-mono);
}
.seal-body {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
}
.seal-content-panel label {
  font-size: 18px;
}
.seal-content-panel .raw-editor {
  height: clamp(240px, 22vw, 480px);
  min-height: 240px;
  font-family: var(--font-mono);
  font-size: var(--tool-body-size, 15px);
  line-height: 1.6;
  border: 1px solid var(--ui-border);
  background: var(--ui-bg);
  padding: 16px;
}
.seal-result {
  padding: var(--tool-panel-space, 32px);
  border-left: 1px solid var(--ui-border);
  background: color-mix(in srgb, var(--ui-surface) 30%, var(--ui-bg));
  min-width: 0;
}
.seal-content-panel {
  padding: var(--tool-panel-space, 32px);
}
.seal-content-panel label,
.seal-verification-label {
  font: var(--tool-label-size, 12px)/1.4 var(--font-mono);
  text-transform: uppercase;
}
.seal-body {
  min-height: 384px;
}
.seal-actions {
  padding-top: 16px;
  border-top: 1px solid var(--ui-border);
}
.seal-verification-label {
  display: block;
  margin-bottom: 24px;
}
.seal-outcome {
  padding: 20px;
  border: 1px solid var(--ui-border);
  border-left: 4px solid var(--ui-border-strong);
  background: var(--ui-surface);
}
.seal-result.verified .seal-outcome {
  border-left-color: var(--ui-success);
  background: var(--ui-success-bg);
}
.seal-result.failed .seal-outcome {
  border-left-color: var(--ui-danger);
  background: var(--ui-critical-bg);
}
.seal-result h2 {
  margin: 0 0 4px;
  font-size: var(--tool-section-size, 22px);
}
.seal-result .verification-list {
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
  font: var(--tool-label-size, 12px)/1.4 var(--font-mono);
}
.seal-result .verification-list > div {
  padding: 14px;
}
.seal-result .verification-list > div:last-child {
  border-bottom: 0;
}

.seal-result .verification-list {
  margin-top: 24px;
}
.seal-result.verified h2 {
  color: var(--ui-success);
}
.seal-result.failed h2 {
  color: var(--ui-danger);
}
.seal-result > .button {
  margin-top: 16px;
}
.seal-proof {
  padding: 20px var(--tool-toolbar-space, 24px);
  border-top: 1px solid var(--ui-border);
}
.seal-proof pre {
  margin-top: 18px;
}
.seal-example .status-strip {
  border-top: 1px solid var(--ui-border);
}
.seal-help {
  border-top: 1px solid var(--ui-border);
  padding: 18px var(--tool-toolbar-space, 24px);
  border-radius: 0 0 var(--tool-panel-radius) var(--tool-panel-radius);
}
@media (max-width: 767px) {
  .seal-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .seal-result {
    border-left: 0;
    border-top: 1px solid var(--ui-border);
    padding: var(--tool-panel-space, 20px);
  }
}
@media (max-width: 450px) {
  .seal-result,
  .seal-content-panel {
    padding: 20px 16px;
  }
}
</style>
