<script setup lang="ts">
import { nextTick, onBeforeUnmount, onDeactivated, ref, useId, watch } from "vue";
defineProps<{ label: string }>();
const id = useId();
const visible = ref(false);
const pinned = ref(false);
const host = ref<HTMLElement | null>(null);
let closeTimer: ReturnType<typeof setTimeout> | undefined;
const trigger = ref<HTMLButtonElement | null>(null);
const content = ref<HTMLElement | null>(null);
const offset = ref(0);
const above = ref(false);
async function show() {
  clearTimeout(closeTimer);
  visible.value = true;
  await nextTick();
  if (!trigger.value || !content.value) return;
  const anchor = trigger.value.getBoundingClientRect();
  const bubble = content.value.getBoundingClientRect();
  const width = document.documentElement.clientWidth || window.innerWidth;
  const left = Math.max(
    12,
    Math.min(anchor.left + anchor.width / 2 - bubble.width / 2, width - bubble.width - 12),
  );
  offset.value = left - anchor.left;
  above.value =
    window.innerHeight - anchor.bottom < bubble.height + 16 && anchor.top > bubble.height + 16;
}
function close() {
  clearTimeout(closeTimer);
  visible.value = false;
  pinned.value = false;
}
function leave() {
  if (!pinned.value) closeTimer = setTimeout(close, 120);
}
watch(visible, (open, _previous, onCleanup) => {
  if (!open) return;
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
  };
  const outside = (event: PointerEvent) => {
    if (event.target instanceof Node && !host.value?.contains(event.target)) close();
  };
  document.addEventListener("keydown", escape);
  document.addEventListener("pointerdown", outside);
  onCleanup(() => {
    document.removeEventListener("keydown", escape);
    document.removeEventListener("pointerdown", outside);
  });
});
onDeactivated(close);
onBeforeUnmount(() => clearTimeout(closeTimer));
function toggle() {
  pinned.value = !pinned.value;
  if (pinned.value) void show();
  else visible.value = false;
}
</script>
<template>
  <span
    ref="host"
    class="help-tip"
    @mouseenter="show"
    @mouseleave="leave"
    @focusout="close"
    @keydown.esc.stop="close"
  >
    <button
      ref="trigger"
      type="button"
      class="help-trigger"
      :aria-label="label"
      :aria-describedby="id"
      :aria-expanded="visible"
      @focus="show"
      @click="toggle"
    >
      ?
    </button>
    <span
      :hidden="!visible"
      :id="id"
      ref="content"
      class="help-content"
      :class="{ above }"
      :style="{ left: `${offset}px` }"
      role="tooltip"
      ><slot
    /></span>
  </span>
</template>
<style scoped>
.help-tip {
  display: inline-flex;
  position: relative;
  vertical-align: middle;
  flex-shrink: 0;
}
.help-tip .help-trigger {
  display: inline-grid;
  place-items: center;
  padding: 0;
  width: 32px;
  min-height: 32px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ui-fg-muted);
  font: inherit;
  font-size: 15px;
  cursor: pointer;
}
.help-tip .help-trigger:hover {
  background: var(--ui-surface-hover);
}
.help-content {
  position: absolute;
  z-index: 60;
  top: calc(100% + 8px);
  width: max-content;
  max-width: min(280px, calc(100vw - 32px));
  padding: 12px 14px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  background: var(--ui-bg);
  color: var(--ui-fg);
  box-shadow: 0 8px 24px #00000014;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.65;
  text-align: left;
  text-transform: none;
  letter-spacing: normal;
  overflow-wrap: anywhere;
}
.help-content.above {
  top: auto;
  bottom: calc(100% + 8px);
}
@media (pointer: coarse) {
  .help-tip .help-trigger {
    width: 44px;
    min-height: 44px;
  }
}
</style>
