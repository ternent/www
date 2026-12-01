<script setup lang="ts">
import ToolPage from "@/components/ToolPage.vue";
import Examples from "@/modules/examples/Examples.vue";
import { buildGuides } from "@/modules/build-guides/guides";
</script>

<template>
  <ToolPage
    class="examples-page"
    title="Notes"
    description="Write. Share. Keep your history."
    :guide="buildGuides.notes"
  >
    <Examples />
  </ToolPage>
</template>
