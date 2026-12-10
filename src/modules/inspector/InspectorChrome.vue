<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import BrandLogo from "@/components/BrandLogo.vue";
import HeaderTools from "@/components/HeaderTools.vue";
import ThemeModeToggle from "@/modules/ui/components/ThemeModeToggle.vue";
import BuildGuidePanel from "@/components/BuildGuidePanel.vue";
import { buildGuides } from "@/modules/build-guides/guides";
const guideOpen = ref(false);
const guideId = useId();
const guideButton = ref<HTMLButtonElement | null>(null);
async function closeGuide() {
  guideOpen.value = false;
  await nextTick();
  guideButton.value?.focus();
}
</script>
<template>
  <header class="workbench-header">
    <div class="inspector-brand">
      <RouterLink to="/" aria-label="ternent.dev home"><BrandLogo aria-hidden="true" /></RouterLink>
      <h1 tabindex="-1">Inspector</h1>
      <slot><p>Your file. A closer look.</p></slot>
    </div>
    <div class="inspector-tools">
      <slot name="actions" />
      <button
        ref="guideButton"
        type="button"
        class="button build-entry"
        :aria-expanded="guideOpen"
        :aria-controls="guideId"
        @click="guideOpen = !guideOpen"
        @keydown.esc.stop.prevent="closeGuide"
      >
        <span aria-hidden="true">&lt;/&gt;</span> Build with this
      </button>
      <HeaderTools />
      <ThemeModeToggle />
    </div>
  </header>
  <div v-if="guideOpen" class="inspector-guide">
    <BuildGuidePanel :id="guideId" :guide="buildGuides.inspector" @close="closeGuide" />
  </div>
</template>
