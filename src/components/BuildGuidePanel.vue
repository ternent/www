<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import HelpTip from "./HelpTip.vue";
import { libraryThemes } from "@/app/config/libraries";
import { useThemeMode } from "@/modules/ui";
import { buildBrief, installCommand, type BuildGuide } from "@/modules/build-guides/guides";
const props = defineProps<{ guide: BuildGuide; id: string }>();
const { mode } = useThemeMode();
const emit = defineEmits<{ close: [] }>();
const feedback = ref("");
const codeDetails = ref<HTMLDetailsElement | null>(null);
const briefDetails = ref<HTMLDetailsElement | null>(null);
const command = computed(() => installCommand(props.guide));
const brief = computed(() => buildBrief(props.guide));
let copyRequest = 0;
async function copy(kind: "install" | "code" | "brief") {
  const request = ++copyRequest;
  const text = { install: command.value, code: props.guide.code, brief: brief.value }[kind];
  try {
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(text);
    if (request !== copyRequest) return;
    feedback.value = {
      install: "Install command copied.",
      code: "Code copied.",
      brief: "Agent brief copied.",
    }[kind];
  } catch {
    if (request !== copyRequest) return;
    feedback.value = "Copy unavailable. Select the text to copy.";
    if (kind === "code" && codeDetails.value) codeDetails.value.open = true;
    if (kind === "brief" && briefDetails.value) briefDetails.value.open = true;
  }
}
onBeforeUnmount(() => copyRequest++);
</script>

<template>
  <section
    :id="id"
    class="build-guide"
    :aria-labelledby="`${id}-title`"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="guide-heading">
      <div>
        <span class="guide-muted">From example to application</span>
        <h2 :id="`${id}-title`">{{ guide.title }}</h2>
        <p>{{ guide.description }}</p>
      </div>
      <button
        type="button"
        class="guide-icon"
        aria-label="Close build guide"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <div class="guide-grid">
      <div class="guide-steps">
        <section>
          <h3><span class="guide-step">1</span>Add the packages</h3>
          <div class="guide-install">
            <code>{{ command }}</code
            ><button
              type="button"
              class="button guide-button quiet"
              aria-label="Copy install command"
              @click="copy('install')"
            >
              Copy
            </button>
          </div>
          <span class="guide-muted">For a TypeScript app or Node 22.18+ with ES modules.</span>
        </section>
        <section>
          <h3><span class="guide-step">2</span>Start small</h3>
          <details ref="codeDetails" class="guide-code">
            <summary>Minimal example <span class="guide-muted">TypeScript</span></summary>
            <div class="code-top">
              <span class="guide-muted">{{ guide.filename }}</span
              ><button type="button" class="button guide-button quiet" @click="copy('code')">
                Copy code
              </button>
            </div>
            <pre tabindex="0"><code>{{ guide.code }}</code></pre>
          </details>
        </section>
        <section>
          <h3><span class="guide-step">3</span>Make it your own</h3>
          <div class="agent-actions">
            <button type="button" class="button guide-button primary" @click="copy('brief')">
              Copy agent brief</button
            ><HelpTip label="About the agent brief"
              >A starting task with package versions, API references and acceptance checks. It
              contains no data from the demo.</HelpTip
            >
          </div>
          <details ref="briefDetails" class="guide-brief">
            <summary>Read the brief</summary>
            <pre tabindex="0">{{ brief }}</pre>
          </details>
        </section>
      </div>
      <aside class="guide-references" aria-label="Build references">
        <h3>Packages</h3>
        <div v-for="pkg in guide.packages" :key="pkg.package" class="guide-package">
          <strong
            ><span
              class="package-dot"
              :data-theme="`${libraryThemes[pkg.library]}-${mode}`"
              aria-hidden="true"
            ></span
            >{{ pkg.name }}</strong
          ><code>{{ pkg.version }}</code><span>{{ pkg.role }}</span>
        </div>
        <h3 class="reference-heading">Go deeper</h3>
        <a
          v-for="pkg in guide.packages"
          :key="pkg.package"
          :href="pkg.api"
          target="_blank"
          rel="noopener noreferrer"
          >{{ pkg.name }} API ↗</a
        ><a
          :href="`https://github.com/ternent/www/blob/main/${guide.source}`"
          target="_blank"
          rel="noopener noreferrer"
          >Source for this demo ↗</a
        >
        <div v-if="guide.context" class="guide-context">
          How the pieces fit <HelpTip label="How the pieces fit">{{ guide.context }}</HelpTip>
        </div>
      </aside>
    </div>
    <footer class="guide-footer">
      <span role="status" aria-live="polite">{{ feedback }}</span
      ><button type="button" class="button guide-button quiet" @click="emit('close')">
        Back to the demo ↓
      </button>
    </footer>
  </section>
</template>

<style scoped>
.build-guide {
  min-width: 0;
  border: 1px solid var(--ui-border);
  border-radius: var(--tool-panel-radius);
  background: var(--ui-bg);
  color: var(--ui-fg);
  font-size: 16px;
  line-height: 1.6;
  margin-bottom: 26px;
  box-shadow: var(--tool-panel-shadow);
  animation: guide-appear 160ms ease-out;
}
@keyframes guide-appear {
  from {
    opacity: 0.8;
    transform: translateY(2px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.build-guide h2,
.build-guide h3,
.build-guide p {
  margin: 0;
}
.guide-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 24px 26px;
  border-bottom: 1px solid var(--ui-border);
  background: color-mix(in srgb, var(--ui-surface) 40%, var(--ui-bg));
  border-radius: var(--tool-panel-radius) var(--tool-panel-radius) 0 0;
}
.guide-heading > div {
  min-width: 0;
}
.build-guide h2 {
  font-size: 28px;
  font-weight: 500;
  letter-spacing: -0.04em;
  line-height: 1.3;
  margin: 7px 0 10px;
}
.guide-heading p {
  color: var(--ui-fg-muted);
}
.guide-muted {
  color: var(--ui-fg-muted);
  font-size: 14px;
}
.guide-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.7fr);
}
.guide-steps {
  display: grid;
  gap: 26px;
  padding: 26px;
  min-width: 0;
}
.build-guide h3 {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.025em;
  margin-bottom: 14px;
}
.guide-step {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 1px solid var(--ui-border);
  border-radius: 50%;
  font-size: 14px;
  flex-shrink: 0;
}
.guide-install {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--ui-border);
  border-radius: 7px;
  background: var(--ui-surface);
  padding: 10px 12px;
  margin-bottom: 10px;
  min-width: 0;
}
.build-guide code,
.build-guide pre {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-size: 14px;
  line-height: 1.7;
}
.guide-install code {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-width: 0;
  flex: 1;
}
.guide-icon:hover {
  background: var(--ui-surface-hover);
}
.guide-icon {
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--tool-control-radius);
  background: transparent;
  color: var(--ui-fg-muted);
  font-size: 26px;
  cursor: pointer;
}
.build-guide :focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 3px;
}
.build-guide summary {
  cursor: pointer;
  padding-block: 9px;
}
.guide-code summary {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  list-style: none;
}
.guide-code summary::-webkit-details-marker {
  display: none;
}
.guide-code summary::before {
  content: "›";
  font-size: 22px;
  transition: transform 120ms ease-out;
}
.guide-code[open] summary::before {
  transform: rotate(90deg);
}
.guide-code summary .guide-muted {
  margin-left: auto;
}
.code-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.build-guide pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 380px;
  overflow: auto;
  border: 1px solid var(--ui-border);
  border-radius: 7px;
  background: var(--ui-surface);
  padding: 16px;
  margin: 12px 0 0;
}
.agent-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.guide-brief {
  margin-top: 16px;
}
.guide-brief summary {
  font-size: 14px;
  color: var(--ui-fg-muted);
}
.guide-references {
  padding: 26px;
  border-left: 1px solid var(--ui-border);
  min-width: 0;
  background: color-mix(in srgb, var(--ui-surface) 30%, var(--ui-bg));
}
.guide-package {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 5px 10px;
  margin-bottom: 20px;
}
.guide-package strong {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}
.package-dot {
  width: 5px;
  height: 5px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--ui-primary);
}
.guide-package code {
  color: var(--ui-fg-muted);
}
.guide-package > span {
  grid-column: 1 / -1;
  color: var(--ui-fg-muted);
  font-size: 14px;
}
.reference-heading {
  margin-top: 28px !important;
}
.guide-references a {
  display: block;
  color: var(--ui-primary);
  text-decoration: none;
  padding: 7px 0;
  overflow-wrap: anywhere;
}
.guide-references a:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.guide-context {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ui-fg-muted);
  font-size: 14px;
  margin-top: 16px;
}
.guide-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--ui-border);
  padding: 14px 26px;
}
.guide-footer > span {
  color: var(--ui-primary);
  font-size: 14px;
}
.guide-footer > button {
  margin-left: auto;
}
@media (max-width: 760px) {
  .guide-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .guide-references {
    border-left: 0;
    border-top: 1px solid var(--ui-border);
  }
}
@media (prefers-reduced-motion: reduce) {
  .build-guide {
    animation: none;
  }
}
@media (max-width: 450px) {
  .guide-heading,
  .guide-steps,
  .guide-references {
    padding: 22px 18px;
  }
  .build-guide h2 {
    font-size: 26px;
  }
  .guide-footer {
    padding: 14px 18px;
  }
  .guide-icon {
    min-width: 44px;
    min-height: 44px;
  }
}
</style>
