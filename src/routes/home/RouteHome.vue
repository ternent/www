<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { appConfig } from "@/app/config/app.config";
import { packageVersions } from "@/app/config/packages";
import { useThemeMode } from "@/modules/ui";
import ArchitectureMap from "./ArchitectureMap.vue";

const { mode } = useThemeMode();
const mounted = ref(false);
const themeMode = computed(() => (mounted.value ? mode.value : appConfig.defaultThemeMode));
onMounted(() => {
  mounted.value = true;
});
const packages = [
  {
    id: "identity",
    name: "Identity",
    theme: "aurora",
    pkg: "@ternent/identity",
    version: packageVersions.identity,
    title: "An identity you can take with you.",
    text: "Create one identity locally for post-quantum signatures and hybrid encryption. Share its public identity so others can verify signatures and encrypt content for you. Recover your private root with a 24-word phrase.",
    detail:
      "Identity uses ML-DSA-65 signatures and ML-KEM-768 + X25519 hybrid encryption keys, derived separately from one private root. A key identifies a signer. Connecting that signer to a person still needs a trusted introduction.",
    action: "Create or recover an identity",
    target: "/demo/identity",
    source: "identity",
  },
  {
    id: "encryption",
    name: "Armour",
    theme: "armour",
    pkg: "@ternent/armour",
    version: packageVersions.armour,
    title: "Private before it leaves your device.",
    text: "Encrypt the content for its intended recipients. Storage can hold the ciphertext, while the people with the matching keys can read it. The example includes plaintext notes and optionally encrypted batches.",
    detail:
      "Armour uses age with ML-KEM-768 + X25519 hybrid recipients for identities and permission keys. Password-protected backups use age’s scrypt passphrase mode. Record encryption leaves signatures and public metadata visible.",
    action: "Inspect the encrypted payload",
    target: "/inspect/entries?example=notes&focus=encrypted-payload",
    source: "armour",
  },
  {
    id: "verification",
    name: "Seal",
    theme: "proof",
    pkg: "@ternent/seal",
    version: packageVersions.seal,
    title: "Proof that travels with the file.",
    text: "A signature lets someone check whether content matches what a particular key signed. Seal packages that proof so it can travel with a file, a release or an exported history.",
    detail:
      "Seal creates an ML-DSA-65 detached proof over a SHA-256 content hash. Verification needs the original content and public proof. It does not need the private signing key.",
    action: "Verify a signed document",
    target: "/examples/seal",
    source: "seal",
  },
  {
    id: "history",
    name: "Ledger",
    theme: "ledger",
    pkg: "@ternent/ledger",
    version: packageVersions.ledger,
    title: "Keep the changes. Rebuild the view.",
    text: "Each change becomes an entry. A commit groups entries into signed, linked history. Replaying verified entries derives the current application state. Export the history to rebuild that state elsewhere.",
    detail:
      "Ledger handles signed history, staging, verification and comparison. Concord reconstructs application state from readable events. Agreement requires equivalent readable history and deterministic models.",
    action: "Follow the commit history",
    target: "/inspect/history?example=notes&focus=latest-commit",
    source: "ledger",
  },
];
</script>
<template>
  <main id="main-content" class="story home-page" tabindex="-1">
    <section id="overview" class="story-hero" tabindex="-1">
      <div class="hero-frame">
        <div class="hero-main">
          <p class="eyebrow">ternent</p>
          <h1 tabindex="-1">
            <span class="hero-line">Software built on </span
            ><em class="hero-line">signed history.</em>
          </h1>
          <p class="hero-description">
            Your data, your keys, your copy. A different foundation for applications.
          </p>
          <div class="hero-actions">
            <RouterLink class="primary button" to="/examples">Try it in your browser ↘</RouterLink
            ><RouterLink to="/idea">Start with the idea ↓</RouterLink>
          </div>
        </div>
        <aside class="hero-specification">
          <div class="hero-abstract">
            <p class="hero-footnote">
              Open-source tools for local-first software, with post-quantum signatures and hybrid
              encryption.
            </p>
          </div>
          <div class="hero-cryptography">
            <p class="eyebrow">Cryptography</p>
            <dl>
              <div>
                <dt>History</dt>
                <dd>Signed, append-only</dd>
              </div>
              <div>
                <dt>Signatures</dt>
                <dd>ML-DSA-65</dd>
              </div>
              <div>
                <dt>Encryption</dt>
                <dd>age · ML-KEM-768 + X25519</dd>
              </div>
              <div>
                <dt>Content hashing</dt>
                <dd>SHA-256</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </section>
    <section id="idea" class="story-section idea-section">
      <div class="section-frame">
        <div>
          <p class="eyebrow">The idea</p>
          <h2>Using an app shouldn't mean handing over everything.</h2>
        </div>
        <div class="prose">
          <p>
            Most of the software we use keeps our data in someone else's database. Our access, our
            history and our ability to leave depend on that service.
          </p>
          <p>
            This stack takes a different approach. Applications work with a portable history of
            signed changes. Applications can encrypt sensitive content on your device. You keep a
            copy that another application can verify and rebuild.
          </p>
          <p>
            <strong
              >Services can still help store and move that data. They need much less access to
              what's inside it.</strong
            >
          </p>
        </div>
      </div>
    </section>
    <section id="how-it-works" class="story-section foundation-section">
      <header class="foundation-intro">
        <div class="section-frame">
          <div>
            <p class="eyebrow">Under the surface</p>
            <h2>The history comes first.</h2>
          </div>
          <div class="prose">
            <p>
              An application's current state tells you where things stand. Its history tells you how
              they got there.
            </p>
            <p>
              Record changes in a signed, verifiable history, and that history becomes something you
              can keep, inspect and use to rebuild the application's state. Sensitive content can
              stay encrypted, readable only with the matching keys.
            </p>
          </div>
        </div>
      </header>
      <div class="flow-band">
        <ol class="flow">
          <li>
            <strong>Record</strong>
            <p>Capture a change as a structured entry.</p>
          </li>
          <li>
            <strong>Encrypt</strong>
            <p>Protect sensitive content for its intended recipients.</p>
          </li>
          <li>
            <strong>Commit</strong>
            <p>Group entries into signed, linked history.</p>
          </li>
          <li>
            <strong>Replay</strong>
            <p>Check the history and apply its entries to reconstruct the current state.</p>
          </li>
        </ol>
      </div>
      <div class="foundation-diagram">
        <div class="architecture-introduction">
          <p class="eyebrow">Architecture</p>
          <h3>A small set of building blocks.</h3>
          <p id="architecture-map-description">
            Concord reconstructs application state from readable Ledger history. Seal supplies
            proofs, Armour encrypts content and Identity supplies the keys. Follow each link to its
            explanation.
          </p>
        </div>
        <ArchitectureMap :mode="themeMode" />
      </div>
    </section>
    <section
      v-for="item in packages"
      :id="item.id"
      :key="item.id"
      class="story-section concept-section"
      :data-theme="`${item.theme}-${themeMode}`"
    >
      <div class="section-frame">
        <div>
          <p class="eyebrow">{{ item.name }}</p>
          <h2>{{ item.title }}</h2>
          <RouterLink class="text-link" :to="item.target">{{ item.action }} ↗</RouterLink>
        </div>
        <div class="prose">
          <p>{{ item.text }}</p>
          <p>{{ item.detail }}</p>
          <details>
            <summary>Developer details</summary>
            <p>
              <code>{{ item.pkg }}</code> is independently usable. See the package README for its
              published API and supported formats.
            </p>
            <div class="actions">
              <a
                :href="`https://www.npmjs.com/package/${item.pkg}/v/${item.version}?activeTab=readme`"
                >Published package ↗</a
              ><a :href="`https://github.com/ternent/core/tree/main/packages/${item.source}`"
                >Source on GitHub ↗</a
              >
            </div>
          </details>
        </div>
      </div>
    </section>
    <section
      id="concord"
      class="story-section concept-section"
      :data-theme="`concord-${themeMode}`"
    >
      <div class="section-frame">
        <div>
          <p class="eyebrow">Concord</p>
          <h2>Bring the pieces into an application.</h2>
          <RouterLink class="text-link" to="/examples">Try the notes example ↗</RouterLink>
        </div>
        <div class="prose">
          <p>
            Concord is a portable, verifiable application database. Stage events and commit them to
            signed history; one model reconstructs the state each reader can access.
          </p>
          <p>
            Identity supplies the keys. Armour encrypts content. Seal supplies portable proofs.
            Ledger records and verifies the history. Concord reconstructs application state.
          </p>
          <p>
            Plaintext is the default. Optional record encryption uses reusable permission keys and
            append-only grants. Public identity bundles in the history let grants resolve encryption
            keys locally. Applications own document access, authoring rules, storage and sync.
          </p>
          <details>
            <summary>Developer details</summary>
            <p>
              <code>@ternent/concord</code> reconstructs application state from signed Ledger
              history using your model. Plaintext is the default; permissions optionally encrypt
              records and grants distribute their keys. Your application owns storage, access and
              synchronization.
            </p>
            <p>
              Signatures use ML-DSA-65 from
              <a href="https://csrc.nist.gov/pubs/fips/204/final">NIST FIPS 204</a>. Hybrid
              encryption combines ML-KEM-768 from
              <a href="https://csrc.nist.gov/pubs/fips/203/final">NIST FIPS 203</a> with X25519
              using
              <a href="https://github.com/C2SP/C2SP/blob/main/age.md"
                >age’s hybrid recipient format</a
              >.
            </p>
            <div class="actions">
              <a
                :href="`https://www.npmjs.com/package/@ternent/concord/v/${packageVersions.concord}?activeTab=readme`"
                >Published package ↗</a
              >
              <a href="https://github.com/ternent/core/tree/main/packages/concord"
                >Source on GitHub ↗</a
              >
            </div>
          </details>
        </div>
      </div>
    </section>
    <section id="open-source" class="story-section concept-section source-section">
      <div class="section-frame">
        <div>
          <p class="eyebrow">Built in the open</p>
          <h2>Follow the code.</h2>
        </div>
        <div class="prose">
          <p>
            The libraries and examples are open source. This site uses exact versions of the
            published packages. Their READMEs describe the current APIs; main branches can contain
            work in progress.
          </p>
          <div class="source-links">
            <a href="https://github.com/ternent/core"
              ><strong>ternent/core ↗</strong><span>The five core libraries</span></a
            ><a href="https://github.com/ternent/www"
              ><strong>ternent/www ↗</strong><span>This website and examples</span></a
            >
          </div>
        </div>
      </div>
    </section>
    <section id="about" class="story-section about-section">
      <div class="about-content">
        <div class="about-copy">
          <p class="eyebrow">Work with the architecture</p>
          <h2>Build software around data people can own.</h2>
          <p>
            Discuss an integration, explore the libraries or contribute to the open-source stack.
          </p>
        </div>
        <div class="about-action">
          <a class="button primary contact-button" href="mailto:sam@ternent.dev"
            >Discuss an integration <span aria-hidden="true">↗</span></a
          >
          <span class="contact-address">sam@ternent.dev</span>
        </div>
      </div>
    </section>
  </main>
</template>
