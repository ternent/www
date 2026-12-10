<script setup lang="ts">
import { nextTick, ref, useId } from "vue";
import BuildGuidePanel from "./BuildGuidePanel.vue";
import { useRoute } from "vue-router";
import { toolLinks } from "@/app/config/tools";
import type { BuildGuide } from "@/modules/build-guides/guides";
const exampleLinks = toolLinks.filter((tool) => tool.id !== "inspector");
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
    <div class="tool-frame">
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
      <nav class="tool-navigation" aria-label="Tools">
        <RouterLink
          v-for="tool in exampleLinks"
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
      <BuildGuidePanel v-if="guide && guideOpen" :id="guideId" :guide="guide" @close="closeGuide" />
      <div class="tool-workspace"><slot /></div>
    </div>
  </main>
</template>

<style scoped>
.tool-page {
  min-width: 0;
  width: 100%;
  max-width: none;
  padding: clamp(24px, 2.5vw, 48px) var(--tool-gutter, 32px);
}
.tool-frame {
  min-width: 0;
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
}
.tool-workspace > :deep(.document-workbench) {
  border: 0;
}
.tool-workspace > :deep(.next-example),
.tool-workspace > :deep(.identity-about) {
  margin: 0;
  padding: 16px var(--tool-toolbar-space, 24px);
}
.tool-workspace > :deep(.identity-about) {
  max-width: 65ch;
}
.tool-heading {
  padding: 24px var(--tool-toolbar-space, 24px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}
.tool-heading .build-entry {
  flex-shrink: 0;
  background: transparent;
  padding: 8px 12px;
}
.build-entry[aria-expanded="true"] {
  color: var(--ui-primary);
  background: var(--ui-primary-muted);
}
.tool-heading h1 {
  font-size: clamp(24px, 2vw, 28px);
  line-height: 1.12;
  letter-spacing: -0.025em;
  font-weight: 500;
}
.tool-heading p {
  margin: 4px 0 0;
  max-width: 46ch;
  font-size: var(--tool-body-size, 15px);
  line-height: 1.6;
  color: var(--ui-fg-muted);
}
.tool-heading .eyebrow {
  margin: 0 0 6px;
  color: var(--ui-primary);
  font: 500 12px/1.4 var(--font-mono);
}
.tool-navigation {
  display: flex;
  flex-wrap: wrap;
  border-top: 1px solid var(--ui-border);
  border-bottom: 1px solid var(--ui-border);
  margin: 0;
  padding-inline: var(--tool-toolbar-space, 24px);
  background: var(--ui-surface);
}
.tool-navigation a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 12px 16px;
  text-decoration: none;
  font: var(--tool-label-size, 12px)/1.4 var(--font-mono);
}
.tool-navigation a:hover {
  background: var(--ui-surface-hover);
}
.tool-navigation a[aria-current] {
  color: var(--ui-primary);
  background: var(--ui-primary-muted);
  border-bottom: 2px solid var(--ui-primary);
  margin-bottom: -1px;
}
.tool-frame > :deep(.build-guide) {
  margin: 0;
  border: 0;
  border-top: 1px solid var(--ui-border);
  border-radius: 0;
}
@media (max-width: 767px) {
  .tool-page {
    padding: 20px;
  }
  .tool-heading {
    padding: 20px 16px;
  }
  .tool-heading h1 {
    font-size: 24px;
  }
  .tool-navigation a {
    padding: 12px 8px;
    justify-content: center;
  }
  .tool-navigation {
    padding-inline: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
