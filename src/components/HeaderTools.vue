<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { onClickOutside } from "@vueuse/core";
import { toolLinks } from "@/app/config/tools";
import { libraryThemes } from "@/app/config/libraries";
import { useThemeMode } from "@/modules/ui";
import { appConfig } from "@/app/config/app.config";

const emit = defineEmits<{ navigate: [] }>();
const route = useRoute();
const { mode } = useThemeMode();
const mounted = ref(false);
const iconMode = computed(() => (mounted.value ? mode.value : appConfig.defaultThemeMode));
onMounted(() => (mounted.value = true));
const disclosure = ref<HTMLDetailsElement | null>(null);
const active = (tool: (typeof toolLinks)[number]) =>
  route.path === tool.path || (!tool.exact && route.path.startsWith(`${tool.path}/`));
const toolsActive = computed(() => toolLinks.some(active));
function close(restoreFocus = false) {
  if (!disclosure.value) return;
  disclosure.value.open = false;
  if (restoreFocus) disclosure.value.querySelector("summary")?.focus();
}
function navigate() {
  close();
  emit("navigate");
}
function focusOut(event: FocusEvent) {
  if (!disclosure.value?.contains(event.relatedTarget as Node | null)) close();
}
watch(
  () => route.fullPath,
  () => close(),
);
onClickOutside(disclosure, () => close());
</script>

<template>
  <details
    ref="disclosure"
    class="header-tools"
    @keydown.esc.stop.prevent="close(true)"
    @focusout="focusOut"
  >
    <summary :class="{ active: toolsActive }">
      Tools
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" />
      </svg>
    </summary>
    <ul class="tool-links">
      <li v-for="tool in toolLinks" :key="tool.path">
        <RouterLink
          :to="tool.path"
          :aria-current="active(tool) ? 'page' : undefined"
          @click="navigate"
        >
          <svg
            class="tool-icon"
            :data-theme="`${libraryThemes[tool.library]}-${iconMode}`"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            aria-hidden="true"
          >
            <path v-if="tool.id === 'notes'" d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h4" />
            <path
              v-else-if="tool.id === 'solid'"
              d="m4 7 2 2 4-4M13 7h7M4 13l2 2 4-4M13 13h7M4 19h16"
            />
            <g v-else-if="tool.id === 'inspector'">
              <path d="M12 4H5v16h14v-6" />
              <circle cx="16" cy="8" r="4" />
              <path d="m19 11 3 3" />
            </g>
            <path
              v-else-if="tool.id === 'seal'"
              d="m12 3-8 3v6c0 5 8 9 8 9s8-4 8-9V6l-8-3ZM8 12l3 3 5-6"
            />
            <g v-else>
              <circle cx="8" cy="9" r="4" />
              <path d="m11 12 9 9m-4-4 3-3m-6 0 3-3" />
            </g>
          </svg>
          <span class="tool-copy"
            ><strong>{{ tool.label }}</strong><small>{{ tool.description }}</small></span
          >
        </RouterLink>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.header-tools {
  position: relative;
}
summary {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding-block: 12px;
  list-style: none;
  cursor: pointer;
  font-size: 15px;
  font-weight: 500;
}
summary::-webkit-details-marker {
  display: none;
}
summary.active,
summary:hover {
  color: var(--ui-secondary);
}
summary svg {
  width: 14px;
  height: 14px;
}
.header-tools[open] summary svg {
  transform: rotate(180deg);
}
.tool-links {
  position: absolute;
  top: calc(100% + 8px);
  right: -12px;
  z-index: 1;
  width: 310px;
  max-width: calc(100vw - 48px);
  margin: 0;
  padding: 8px;
  list-style: none;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-bg);
  box-shadow:
    0 4px 12px color-mix(in srgb, var(--ui-fg) 5%, transparent),
    0 16px 40px color-mix(in srgb, var(--ui-fg) 8%, transparent);
}
.tool-links a {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 13px;
  padding: 13px 12px;
  border-radius: 8px;
  white-space: normal;
  transition:
    color 150ms,
    background-color 150ms;
}
.tool-icon {
  width: 22px;
  height: 22px;
  margin-top: 3px;
  flex-shrink: 0;
  color: color-mix(in srgb, var(--ui-primary) 55%, var(--ui-fg-muted));
}
.tool-copy {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.tool-copy strong {
  font-size: 16px;
  font-weight: 500;
}
.tool-copy small {
  color: var(--ui-fg-muted);
  font-size: 14px;
  line-height: 1.5;
}
.tool-links a:hover {
  background: var(--ui-surface);
  color: var(--ui-secondary);
}
.tool-links a[aria-current] {
  background: var(--ui-primary-muted);
  color: var(--ui-primary);
}
.tool-links a[aria-current]::after {
  display: none;
}
summary:focus-visible,
.tool-links a:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}
@media (max-width: 750px) {
  .header-tools {
    grid-column: 1 / -1;
  }
  summary {
    padding: 10px;
  }
  .tool-links {
    position: static;
    width: 100%;
    max-width: none;
    padding: 0 8px 8px;
    border: 0;
    box-shadow: none;
  }
}
</style>
