<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import BuildGuidePanel from "./BuildGuidePanel.vue";
import { useRoute } from "vue-router";
import { toolLinks } from "@/app/config/tools";
import type { BuildGuide } from "@/modules/build-guides/guides";
defineProps<{ title: string; description: string; eyebrow?: string; guide?: BuildGuide }>();
const route = useRoute();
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
        <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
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
    <nav class="tool-navigation" aria-label="Tools">
      <RouterLink
        v-for="tool in toolLinks"
        :key="tool.id"
        :to="tool.path"
        :aria-current="
          route.path === tool.path || (!tool.exact && route.path.startsWith(`${tool.path}/`))
            ? 'page'
            : undefined
        "
        >{{ tool.label }}</RouterLink
      >
    </nav>
    <div class="tool-workspace"><slot /></div>
  </main>
</template>

<style scoped>
.tool-page {
  min-width: 0;
  width: 100%;
  max-width: none;
  padding: 0;
}
.tool-workspace {
  padding: var(--tool-gutter, 32px);
}
.tool-heading {
  padding: var(--tool-heading-space, 40px) var(--tool-gutter, 32px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--ui-border);
  background-image:
    linear-gradient(var(--grid-ink) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid-ink) 1px, transparent 1px);
  background-size: 24px 24px;
}
.build-entry {
  flex-shrink: 0;
}
.build-entry[aria-expanded="true"] {
  color: var(--ui-primary);
  background: var(--ui-primary-muted);
}
.tool-heading h1 {
  font-size: var(--tool-heading-size, 36px);
  line-height: 1.12;
  letter-spacing: -0.025em;
  font-weight: 600;
}
.tool-heading p {
  margin: 8px 0 0;
  max-width: 46ch;
  font-size: var(--tool-intro-size, 18px);
  line-height: 1.6;
  color: var(--ui-fg-muted);
}
.tool-heading .eyebrow {
  margin: 0 0 8px;
  color: var(--ui-primary);
  font: 600 var(--tool-label-size, 12px)/1.4 var(--font-mono);
}
.tool-navigation {
  display: flex;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--ui-border);
  margin: 0;
  padding-inline: var(--tool-gutter, 32px);
  background: var(--ui-surface-low);
}
.tool-navigation a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 12px 20px;
  text-decoration: none;
  font: var(--tool-label-size, 12px)/1.4 var(--font-mono);
  border-right: 1px solid var(--ui-border);
}
.tool-navigation a:first-child {
  border-left: 1px solid var(--ui-border);
}
.tool-navigation a:hover {
  background: var(--ui-surface-hover);
}
.tool-navigation a[aria-current] {
  color: var(--ui-primary);
  background: var(--ui-surface);
  border-bottom: 2px solid var(--ui-primary);
  margin-bottom: -1px;
}
.tool-page > :deep(.build-guide) {
  margin: var(--tool-space, 24px) var(--tool-gutter, 32px) 0;
}
@media (max-width: 767px) {
  .tool-page {
    padding: 0;
  }
  .tool-workspace {
    padding: 20px;
  }
  .tool-heading {
    padding: 32px 20px;
  }
  .tool-heading h1 {
    font-size: 26px;
  }
  .tool-navigation a {
    padding-inline: 12px;
    flex: 1 1 auto;
  }
  .tool-navigation {
    padding-inline: 20px;
  }
}
</style>
