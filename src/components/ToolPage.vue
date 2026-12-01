<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import BuildGuidePanel from "./BuildGuidePanel.vue";
import type { BuildGuide } from "@/modules/build-guides/guides";
defineProps<{ title: string; description: string; guide?: BuildGuide }>();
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
  <main id="main-content" class="story tool-page" tabindex="-1">
    <header class="tool-heading">
      <div>
        <h1 tabindex="-1">{{ title }}</h1>
        <p>{{ description }}</p>
      </div>
      <button
        v-if="guide"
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
    </header>
    <BuildGuidePanel v-if="guide && guideOpen" :id="guideId" :guide="guide" @close="closeGuide" />
    <slot />
  </main>
</template>

<style scoped>
.tool-page {
  min-width: 0;
  padding-block: clamp(32px, 5vw, 56px) clamp(64px, 8vw, 104px);
}
.tool-heading {
  margin-bottom: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 22px;
  flex-wrap: wrap;
}
.build-entry {
  gap: 9px;
  flex-shrink: 0;
}
.tool-heading .build-entry[aria-expanded="true"] {
  color: var(--ui-primary);
  border-color: color-mix(in srgb, var(--ui-primary) 50%, var(--ui-border));
  background: var(--ui-primary-muted);
}
.tool-heading .build-entry[aria-expanded="true"]:hover {
  background: color-mix(in srgb, var(--ui-primary) 12%, var(--ui-bg));
}
.tool-heading h1 {
  font-size: clamp(30px, 4vw, 42px);
  line-height: 1.15;
  letter-spacing: -0.045em;
  font-weight: 500;
}
.tool-heading p {
  margin: 12px 0 0;
  max-width: 46ch;
  font-size: 18px;
  line-height: 1.7;
  color: var(--ui-fg-muted);
}
</style>
