<script setup lang="ts">
import ToolPage from "@/components/ToolPage.vue";
import Examples from "@/modules/examples/Examples.vue";
import { buildGuides } from "@/modules/build-guides/guides";
</script>

<template>
  <ToolPage
    class="examples-page"
    title="Notes"
    eyebrow="Tool / Portable notes · Concord + Ledger"
    description="Write. Share. Keep your history."
    :guide="buildGuides.notes"
  >
    <Examples />
    <p class="next-example">
      <RouterLink to="/examples/solid">Try a real list in your Solid Pod →</RouterLink>
    </p>
  </ToolPage>
</template>

<style scoped>
.next-example {
  margin-top: 24px;
  font-size: 16px;
}
</style>
