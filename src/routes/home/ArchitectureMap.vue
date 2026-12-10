<script setup lang="ts">
import type { ThemeMode } from "@/app/config/app.config";

defineProps<{ mode: ThemeMode }>();
</script>

<template>
  <nav
    class="architecture-map"
    aria-label="Runtime building blocks"
    aria-describedby="architecture-map-description"
  >
    <RouterLink
      class="architecture-node architecture-node-wide"
      data-node="concord"
      to="/concord"
      :data-theme="`concord-${mode}`"
    >
      <span class="node-role">Application database</span>
      <strong>Concord</strong><span class="node-description">State from readable history</span>
      <span class="node-detail" aria-hidden="true">↗</span>
    </RouterLink>
    <div class="architecture-line" aria-hidden="true"></div>
    <RouterLink
      class="architecture-node architecture-node-wide"
      data-node="ledger"
      to="/ledger"
      :data-theme="`ledger-${mode}`"
    >
      <span class="node-role">History</span>
      <strong>Ledger</strong><span class="node-description">Signed, append-only history</span>
      <span class="node-detail" aria-hidden="true">↗</span>
    </RouterLink>
    <div class="architecture-branch" aria-hidden="true"></div>
    <RouterLink class="architecture-node" data-node="seal" to="/seal" :data-theme="`proof-${mode}`">
      <span class="node-role">Verification</span>
      <strong>Seal</strong><span class="node-description">Portable proofs</span>
      <span class="node-detail" aria-hidden="true">↗</span>
    </RouterLink>
    <RouterLink
      class="architecture-node"
      data-node="armour"
      to="/armour"
      :data-theme="`armour-${mode}`"
    >
      <span class="node-role">Privacy</span>
      <strong>Armour</strong><span class="node-description">Client-side encryption</span>
      <span class="node-detail" aria-hidden="true">↗</span>
    </RouterLink>
    <div class="architecture-branch architecture-branch-join" aria-hidden="true"></div>
    <RouterLink
      class="architecture-node architecture-node-wide"
      data-node="identity"
      to="/identity"
      :data-theme="`aurora-${mode}`"
    >
      <span class="node-role">Trust foundation</span>
      <strong>Identity</strong><span class="node-description">Portable signing keys</span>
      <span class="node-detail" aria-hidden="true">↗</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.architecture-map {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--home-diagram-gap, 24px);
  width: 100%;
  max-width: calc(
    2 * var(--home-diagram-branch-width, 276px) + var(--home-diagram-gap, 24px) + 2 *
      var(--home-diagram-padding, 40px) + 2px
  );
  padding: var(--home-diagram-padding, 40px);
  border: 1px solid var(--ui-border-strong);
  background: var(--ui-surface);
}
.architecture-node {
  position: relative;
  display: grid;
  gap: 0;
  padding: clamp(16px, 1.25vw, 24px);
  border: 1px solid var(--ui-border);
  border-left: 4px solid var(--library-accent);
  background: var(--library-bg);
  text-decoration: none;
  transition: border-color 100ms ease-out;
}
.architecture-node:is(:hover, :focus-visible) {
  border-color: var(--library-accent);
  border-left-color: var(--library-accent);
}
.architecture-node strong {
  color: var(--ui-fg);
  font: 500 var(--home-title-size, 22px)/1.25 var(--font-heading);
  letter-spacing: -0.015em;
}
.node-role {
  color: var(--library-accent);
  font: 500 var(--home-label-size, 12px)/1.4 var(--font-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.node-description {
  font-size: var(--home-detail-size, 15px);
  line-height: 1.6;
  color: var(--ui-fg-muted);
}
.node-detail {
  position: absolute;
  top: 50%;
  right: 16px;
  transform: translateY(-50%);
  color: var(--library-accent);
}
.architecture-node-wide {
  grid-column: 1 / -1;
  width: var(--home-diagram-node-width, 320px);
  max-width: 100%;
  justify-self: center;
}
[data-node="ledger"] {
  width: var(--home-diagram-ledger-width, 384px);
}
.architecture-node:not(.architecture-node-wide) {
  width: 100%;
  max-width: var(--home-diagram-branch-width, 276px);
  justify-self: end;
}
[data-node="armour"] {
  justify-self: start !important;
}
.architecture-line,
.architecture-branch {
  grid-column: 1 / -1;
  position: relative;
  height: var(--home-diagram-line, 28px);
  color: var(--ui-border-strong);
}
.architecture-branch {
  height: var(--home-diagram-branch, 40px);
}
.architecture-line::after,
.architecture-branch::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  background: currentColor;
}
.architecture-branch::after {
  bottom: 50%;
}
.architecture-branch::before {
  content: "";
  position: absolute;
  top: 50%;
  bottom: 0;
  left: calc((100% - var(--home-diagram-gap, 24px)) / 4);
  right: calc((100% - var(--home-diagram-gap, 24px)) / 4);
  border: 1px solid currentColor;
  border-bottom: 0;
}
.architecture-branch-join::before {
  top: 0;
  bottom: 50%;
  border-top: 0;
  border-bottom: 1px solid currentColor;
}
.architecture-branch-join::after {
  top: 50%;
  bottom: 0;
}
@media (max-width: 767px) {
  .architecture-map {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    padding: 20px;
  }
  .architecture-node-wide,
  [data-node="ledger"],
  .architecture-node:not(.architecture-node-wide) {
    width: 100%;
    max-width: none;
  }
  .architecture-line,
  .architecture-branch {
    display: none;
  }
}
</style>
