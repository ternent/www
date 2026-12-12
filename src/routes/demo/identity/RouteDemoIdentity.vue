<script setup lang="ts">
import ToolPage from "@/components/ToolPage.vue";
import { buildGuides } from "@/modules/build-guides/guides";
import { ref } from "vue";
import DemoIdentityDialog from "@/modules/demo-identity/components/DemoIdentityDialog.vue";
import { useDemoIdentityApi } from "@/modules/demo-identity";
import "@/modules/demo-identity/identity.css";
const props = defineProps<{ mode: "create" | "recover" | "login" }>();
const demoIdentity = useDemoIdentityApi();
const flowBusy = ref(false);
</script>
<template>
  <ToolPage
    class="identity-page"
    title="Identity"
    eyebrow="Tool / Portable keys · Identity"
    description="Your keys. Your identity."
    :guide="buildGuides.identity"
  >
    <div class="document-workbench identity-workbench">
      <nav
        v-if="!demoIdentity.activeIdentity.value"
        class="identity-nav"
        aria-label="Identity demo routes"
        :inert="flowBusy"
        :aria-disabled="flowBusy"
      >
        <RouterLink to="/demo/identity/create">Create</RouterLink
        ><RouterLink to="/demo/identity/recover">Recover</RouterLink
        ><RouterLink to="/demo/identity/login">Unlock</RouterLink>
      </nav>
      <section
        v-if="demoIdentity.activeIdentity.value"
        class="identity-complete"
        aria-label="Active identity"
      >
        <h2>Identity unlocked</h2>
        <p>Your identity is ready on this device.</p>
        <div class="identity-panel identity-handle">
          <strong>{{ demoIdentity.activeIdentity.value.label }}</strong
          ><span class="small muted">Unlocked</span>
        </div>
        <button class="button subtle" type="button" @click="demoIdentity.identity.lock()">
          Lock identity
        </button>
      </section>
      <DemoIdentityDialog :route-mode="props.mode" @busy="flowBusy = $event" />
      <footer class="status-strip">
        <span>Local identity</span>
        <span v-if="demoIdentity.activeIdentity.value">Unlocked in this tab</span>
        <span v-else-if="props.mode === 'login'">Password unlock</span>
        <span v-else>Encrypted when saved</span>
      </footer>
    </div>
    <details class="identity-about">
      <summary>About your identity</summary>
      <p>
        A 24-word phrase recovers your ML-DSA-65 signing and hybrid encryption identity. Your
        password encrypts the saved browser copy with age’s scrypt passphrase mode. Authenticator
        verification is optional. Private identity material stays on this device.
      </p>
    </details>
  </ToolPage>
</template>
