<script setup lang="ts">
defineProps<{ contextLabel?: string; example?: boolean; open?: boolean }>();
</script>
<template>
  <details class="demo-help inspection-help" :open="open">
    <summary>About inspection <span aria-hidden="true">?</span></summary>
    <p>
      Ledger v6 verification checks ML-DSA-65 signatures using public keys in the file. Later signer
      references resolve from earlier verified proofs. These checks do not establish who you should
      trust or whether this is the newest copy.
    </p>
    <p>
      Opening a file never loads an application model or private key from its contents. Declared
      Concord records stay inspectable. They are not evaluated by Concord here. Encrypted contents
      stay protected.
    </p>
    <p v-if="contextLabel">
      This snapshot includes the selected example reader's inspection. Opening a file separately
      uses public inspection and does not import that context.
    </p>
    <p v-if="example">
      This generated example stays in memory until you reload. Your own file is kept separately.
    </p>
    <p v-else>
      Your file stays in this tab, including when switching tools. Close it or reload to clear it.
    </p>
  </details>
</template>
