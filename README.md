# ternent

The project landing page, document inspector and public demos for Ternent's five libraries. The website
consumes published npm packages and exercises their current contracts; core source
is not aliased into the application.

## Development

Use Node 26.13.1 and pnpm 12.21.0, pinned in the version files and package manifest.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

```sh
pnpm check
pnpm preview --port 4174
```

`pnpm check` runs formatting, lint, Vue/TypeScript, website unit tests, actual-library
runtime tests and the production build. The build also verifies generated pages,
manifest links, icons, initial navigation scripts and service-worker precache assets.
Browser interaction and accessibility walkthroughs are Sam's; `pnpm test:e2e` provides
Playwright checks for the current routes and production preview.

The Solid example imports `@ternent/concord/adapters/solid` from the exact published
Concord version below. A standalone checkout installs its storage adapter from npm
with the other libraries.

Vue, Vue Router, Tailwind and Vite SSG provide the site. Vite+ supplies the shared
Vite/Vitest, formatter and linter. The Vite/Vitest package overrides match Vite+'s
bundled versions; Vue SFC checks use `vue-tsc` with the maintained TypeScript 6 API.
Website markup, brand SVG and palette values are owned here. No Ternent UI package
or theme generator is required.

## Published package baseline

| Package             | Reviewed version |
| ------------------- | ---------------- |
| `@ternent/identity` | `0.9.0`          |
| `@ternent/armour`   | `0.6.0`          |
| `@ternent/ledger`   | `0.5.0`          |
| `@ternent/concord`  | `0.7.0`          |
| `@ternent/seal`     | `0.8.0`          |

Identity and Seal use ML-DSA-65 signatures. Armour and Concord permission keys use age
hybrid ML-KEM-768 + X25519 encryption. Password-protected backups use age scrypt.
The current formats are public identity v4, private backup v5, Seal v4, Ledger v6
and Concord record format 3. There is no legacy reader or format migration.

These are exact pins with a committed lockfile. `renovate.json` follows the `next`
dist-tag for the five libraries, groups their updates and requires review. Enable the
Renovate GitHub App for `ternent/www` to activate those update PRs; configuration alone
does not run an updater. The website CI checks the resulting contracts before a
release is accepted. No npm access token is needed to install these public packages.

## Pages

| Path                                                                             | Content                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `/`, `/idea`, `/architecture`                                                    | Overview, the idea and architecture                     |
| `/identity`, `/armour`, `/seal`, `/ledger`, `/concord`                           | Building-block sections                                 |
| `/open-source`, `/about`                                                         | Source and working together                             |
| `/examples`                                                                      | Signed document, readers, plaintext and encrypted notes |
| `/examples/json`, `/examples/history`, `/examples/verification`                  | Legacy redirects to standalone Inspector                |
| `/examples/seal`                                                                 | Sign-once Seal proof verification example               |
| `/examples/solid`                                                                | Signed to-dos with manual Solid document storage        |
| `/inspect`                                                                       | Standalone JSON document inspector                      |
| `/inspect/entries`, `/inspect/history`, `/inspect/json`, `/inspect/verification` | Read-only document views                                |
| `/demo/identity`                                                                 | Local identity demo                                     |
| `/demo/identity/create`, `/demo/identity/recover`, `/demo/identity/login`        | Identity modes                                          |

Story routes share one page and navigate to its sections. Scrolling replaces the URL
without accumulating history entries. Legacy hashes resolve to clean paths. Unknown
in-app routes return to `/`; direct requests for nonexistent pages or assets return HTTP 404.
Tool navigation retains the current example session and unfinished work.

The sitemap lists indexable canonical pages, including Solid to-dos. Story aliases and
Inspector views consolidate under their canonical pages; Identity utility pages use
`noindex`. `llms.txt` describes the libraries and browser tools. The ARD manifest at
`/.well-known/ard.json` is also served at `/.well-known/ai-catalog.json` for older
Lighthouse clients. Its empty `entries` array declares that the website exposes no
callable agent APIs. The build verifies discovery files and sitemap coverage against
the canonical metadata in generated HTML.

The Tools menu and footer link directly to Notes, Solid to-dos, Inspector, Seal content
verification and Identity. Notes, Inspector, Seal and Identity have a closed-by-default
**Build with this** guide above their demos.
It includes exact package pins from the manifest, a tested minimal TypeScript example,
matching versioned API references and a static agent brief. Clipboard failure reveals
selectable code or brief text. Guides render example source as text and do not execute it.
Opening or closing a guide keeps the demo mounted; copying never reads the current
file, reader context, draft, recovery phrase or credentials.

Earlier `/playground` URLs redirect to `/examples`. Former playground/examples inspector paths and hashes redirect to the standalone `/inspect` views.

## Solid to-dos

`/examples/solid` uses the existing local password/authenticator identity flow and the
Solid provider's login SDK. Documents contain plaintext signed history. Solid owns
resource access and sharing; the app changes no access policies or profiles.
The app discovers storage from the signed-in WebID's profile with Inrupt's
`getPodUrlAll`. A single Pod is selected automatically; multiple Pods require a choice.
On first use, name a workspace. Setup creates `/concord/<name-slug>/` in the selected
Pod and writes `.concord.json` immediately. The marker contains only
`{"format":"concord-workspace","version":1,"name":"My workspace"}`. This is generic
workspace metadata; it contains no document index, to-do schema or identity material.
Containers and the marker use create-only writes. Retrying setup reuses an existing
valid marker; invalid or unsupported markers are reported and never overwritten.
Setup failures retain the entered name and can retry.

Reconnect discovers workspace folders under `/concord/` and reads their markers.
Existing `/ternent/` workspaces with `.ternent.json` markers are also recognised,
including remembered selections. They stay at their existing locations; discovery
does not move files or rewrite metadata. Both marker filenames are reserved and
hidden from the document picker. New markers use `concord-workspace`; the reader
also accepts the existing `ternent-workspace` format at version 1.
The remembered workspace, or the sole workspace, is selected automatically; multiple
workspaces require a choice. Missing workspace storage offers creation, while denied
or invalid metadata reads show an error. Workspace setup and directory helpers live
in `src/modules/solid-workspace`; the document adapter retains its pull/push interface.

The directory stays inside the selected workspace, with breadcrumbs stopping at its
root. It shows folders and all files advertised by Solid container metadata except
the workspace's own `.concord.json` marker, which is reserved for setup.
Click a folder to browse it, use breadcrumbs to go back, and click a file to open it.
Listing reads metadata only; document contents are fetched and verified on opening.
Unsupported or invalid files leave the accepted list unchanged.
Enter a new filename to create a list in the current folder; `.json` is added when
needed. Existing files elsewhere in the Pod are left in place. Open by URL supports
those files and shared files, including when no storage is discovered. Opening an
outside file keeps the workspace browser scoped and displays the actual file location.
Discovery and folder-read failures can retry without clearing the filename.
The adapter needs a readable strong ETag and server-enforced conditional writes.

The directory sits beside the list editor and stacks above it on narrow screens.
The connection header is compact once signed in, and the active list shows its
filename and location. Folder or workspace selection only changes the destination for new lists;
Push saves the open document at its existing location. After a successful Push the
directory refreshes so a newly saved file appears. Opening a listed file does not
depend on the new-filename field being filled in.

Create list starts a signed document in memory. Add, edit, complete and remove commit
locally; Push explicitly saves committed bytes. Pull verifies original bytes and
the to-do replay before adopting remote history. Local work survives stale writes,
invalid files and divergent pulls. Loading the Pod copy after a conflict requires
confirmation before replacing local work. Download exports committed local history;
unfinished form edits are excluded. Inspect hands the same bytes to the standalone
Inspector in memory.

Only connection/location preferences (provider, Pod, workspace URL, folder, filename and document URL) are
remembered in session storage. The encrypted identity remains in its existing
browser store. Document contents and
unfinished edits remain in memory until pushed or downloaded. Refresh and provider
redirects lose unpushed work; the page asks before unloading with local changes.
After refresh, reconnect, unlock the identity, and click the saved file in the
remembered folder.

Manual browser review:

1. Connect with a real Solid provider. Check restoring, redirect, failed sign-in and
   retry. Unlock with the existing password/authenticator flow, and check create and
   recovery modes on a separate test identity.
2. With no existing workspace, check that connecting only reads metadata. Give the
   workspace a name and create it; verify its folder and minimal `.concord.json`
   marker in the Pod. Blank names stay disabled; denied reads and failed writes show
   errors and allow retry without losing the name. Check multiple workspaces and
   remembered selection after reconnect. Existing Pod files must remain untouched.
   Check automatic Pod discovery, browse a folder and create with a filename,
   add/edit/complete/remove to-dos, then Push. Confirm the file appears in the
   directory. Refresh, reconnect, unlock and click that file. Confirm the saved list
   returns. Check that blank
   additions, blank edits and unchanged edits stay disabled.
   With multiple Pods, choose one explicitly. Check empty folders, breadcrumbs that
   stop at the workspace root, the hidden/reserved marker,
   refresh, denied folder reads, failed discovery, retries, and Open by URL.
   Clear the new-filename field and confirm existing files can still be clicked.
   Open an older file outside the workspace by URL; its shown location must stay
   accurate and the directory must stay inside the workspace. Switch workspaces
   with an unfinished edit and check the open document and draft remain intact.
3. Open the same saved document in two tabs. Make and save different changes. The
   stale Push must fail without losing local work; Pull must report divergence.
   Download the local copy. Decline Load Pod copy and check it remains; confirm it
   only when ready to replace the local list.
4. Check denied access, an invalid document, a missing ETag, a failed push and expired
   sign-in. Accepted local data must remain visible and recoverable. Verify a Pod URL
   under `/v1/` is not put in the site's API cache.
5. In light/dark and narrow layouts, check keyboard focus, tooltip placement, the
   empty list, pending/disabled controls and errors. Navigate to Notes, Identity and
   Inspector and back with an unfinished edit; it must remain. Check the unload
   warning, and confirm unlocking is needed again after locking the identity.

## Examples ownership and review

`/examples` uses the site header, footer, content width and tool-page heading. The Notes app comes with readers, collections, an entry list and an editor. Inspector has a standalone viewport shell. A compact bottom strip owns auto-commit, staged changes, Commit and Discard. JSON, history and verification live in the standalone Inspector. Inspect document transfers a committed snapshot and the selected reader's inspection in memory; unfinished editor text and drafts stay in Examples.

The editor requires a nonblank title and content before saving or staging. Whitespace-only
fields and unchanged edits keep the action disabled, including title-only whitespace changes.
Existing signed histories remain readable; history review
after a failed save stays available even if the editor fields are empty.

`src/modules/examples/model.ts` owns event validation and a deterministic reducer. Note
identifiers are scoped to their collection. The model accepts Alice and Bob as writers
of plaintext/shared notes and Alice as the writer of her notebook. These are demo
application rules, independent of encryption keys. Every reader uses the same model
configuration for the session; independently opened files never load this model.

`session.ts` owns demo identities, collection-to-permission selection and the optional
auto-commit convenience. Every change uses Concord's `stage` then `commit`; a draft
holds plaintext or one permission. Concord owns permission discovery, grant recovery
and application replay. Ledger owns signed history and verifies original canonical bytes.

Suggested review:

1. Read Plaintext notes as every reader. Anyone holding the file can read those notes;
   the demo model allows Alice and Bob to edit them.
2. Read Shared notes as Alice and Bob, then as Eve and Public view. The latter readers
   have no granted keys. Public view uses a disposable identity without grants.
3. Open Alice's notebook as Alice and grant Bob the key. Bob can then read historical
   notes, but the model still prevents him from editing that collection. Grants cannot
   be revoked; future confidentiality changes require another permission.
4. Disable auto-commit and stage a change. Reader/collection changes and grants are
   disabled until Commit or Discard. Inspect and export still use committed history.
5. Inspect a committed snapshot, navigate between tools and return to unfinished editor
   text or staged work. Reader state is supplied only for a matching verified document,
   head and declared model. Protected batch contents are not inferred from that state.
6. Export a file and open it independently in Inspector. It verifies without reader keys
   or a model. Alter a copy and reopen it to browse untrusted evidence and the error.

Demo identities and drafts stay in memory. This is a single-tab host simulating readers,
not isolation between real users. Reload clears keys and work. Exports contain committed
history with encrypted grants, without private identity backups or reader context.
Unreadable counts describe encrypted batches, never event counts or distinct notes.
Earlier group-based exports are not migrated or replayed as trusted notes.

## Homepage destinations

Homepage calls to action open a working scenario rather than an empty tool:

- Identity → `/demo/identity` for the existing create/recover/unlock flow.
- Armour → `/inspect/entries?example=notes&focus=encrypted-payload`.
- Ledger → `/inspect/history?example=notes&focus=latest-commit`.
- Concord → `/examples` for editable plaintext and encrypted notes.
- Seal → `/examples/seal` for a real `@ternent/seal` file proof.

The Notes inspection preset generates a separate signed document in this tab and opens
it without reader context. Semantic focus resolves to the generated record IDs. Tabs and
browser navigation keep the preset; selecting another record clears its preset focus.
Refresh/new tabs create a fresh instance of the same scenario, not the same signed bytes.
URLs contain only known preset/view/focus names, not file contents, signing keys or
reader reports. Unknown presets cannot load code or remote documents.

The preset and the ordinary file inspector have two separate in-memory contexts.
“Your files” returns to the current imported file; opening a homepage preset does not
replace that file or change unfinished edits/staged events in the notes application.
Close on the preset returns to Your files. Ordinary `/inspect` stays a file-opening tool.

The Seal example signs the initial UTF-8 bytes once with a disposable local identity.
Editing the text invalidates the displayed result until verification runs again.
Verification calls Seal's public API and reports content-hash and proof-signature checks
separately, without treating the included key as a trusted person. Restore never re-signs.
Its content/proof stay in memory across navigation and clear on reload. This does not add
Seal proof import/verification to the Ledger document inspector.

## Standalone document inspector

Open `/inspect` to drag in a JSON file, choose a file or paste JSON. Its standalone
viewport shell has a compact header, file controls and linkable view navigation.
File details live in Overview. Tree/value, entries/detail, history/detail and
verification/evidence panels scroll independently. Findings, trust explanations and
inspection help live in a collapsible diagnostics region above the status bar. The tool accepts
UTF-8 text up to 16 MiB and keeps it in memory. Navigation between tools retains the
opened file; Close or reload clears the session. File contents are not uploaded,
stored in browser storage or executed. Download original returns the original bytes.

The JSON browser supports arbitrary JSON, with lazy expansion, bounded value previews
and paged children. The parsed view uses JavaScript number semantics and last-value
duplicate-key handling; Source always retains the exact input. Malformed JSON remains
available as source, without a parsed or trusted view.

Ledger version 6 documents use the published `openLedger(originalBytes)` interface.
Canonical bytes, hashes, signatures and linkage must all pass before verified history
or application context is displayed. The Inspector does not normalize or repair input.
Valid signatures establish integrity against included keys, not personal trust,
freshness or application validity.

The website owns record presentation. When verification fails, safely readable v6
records remain available as explicitly untrusted evidence. Source-position locators
identify them; verified commit/entry IDs, head and partial verification counts are not
invented. Unknown versions and earlier formats remain available through JSON and source.

Later stored proofs reference an author introduced in an earlier proof. Ledger resolves
these references using verified history and returns complete public signing descriptors.
Inspector keeps the original stored records and exposes the verified signing identity separately.
Failed references remain untrusted claims, without verified IDs or application context.

Concord declarations, public identity bundles, permission records, grant targets and plaintext batches are shown
as recorded. The Inspector does not independently implement Concord's acceptance rules,
load models or recover keys. Application replay is labelled not run unless the example
supplies its matching committed reader result in memory. That result shows state,
accepted permissions/grants, unreadable batches and reader-relative rejections. It does
not expose keys, unfinished drafts or reconstructed guesses about encrypted events.

`src/modules/inspector` owns shared record, history, source and verification presentation.
The host route owns the separate notes preset. Files and reader context stay in memory;
original downloads contain only the original bytes. Non-Inspector tools share ToolPage;
all tools use the same theme tokens and retain tool navigation. Tests cover signed and tampered files,
foreign models, duplicate keys, byte preservation, malformed records, escaped content,
file-open races, route navigation and preservation of unfinished work.

## Local identity demo

The separate identity demo keeps an encrypted identity in browser local storage.
Identity supplies mnemonic recovery and key derivation; Armour supplies age-compatible
passphrase encryption. Explicit unlock is used in both development and production. Passphrase encryption and
decryption run in a dedicated browser worker; Node tests use the same byte/armor
implementation directly. Identity backups use version 5 with ML-DSA-65 signing and hybrid ML-KEM-768 + X25519 encryption keys.
Creation and recovery use 24-word phrases only. The library owns backup validation and derivation;
the demo displays the public identity ID. Old backups and envelopes have no compatibility reader.
No identity material is sent to a server.

## Manual browser review

Tools use the Swiss Obsidian light/dark tokens, locally hosted Space Grotesk, Inter
and JetBrains Mono fonts, sharp borders and restrained state transitions. Homepage
grids use the available viewport width with fluid padding, capped CSS typography
and paragraph measures up to 65ch. Notes, Seal, Identity and Solid to-dos use the
same full-width site chrome and tool workspace gutters with a more compact type
scale. Notes and Solid sidebars have independent width limits; Identity forms keep
readable measures within the full-width workbench. Marketing
and demonstration pages retain the site header/footer; Inspector fills the viewport
with independently scrolling panes. Notes keeps the list visible and offers an editable
blank note in an empty collection. Inspector places raw records behind disclosures
and starts document structure open, so supported and ordinary JSON remain browsable. Identity shows
the 24-word recovery phrase and accepts valid 24-word recovery phrases only. Authenticator QR codes retain a white backing for scannability in both themes.

Example tools share a compact heading, local navigation and application inside one
frame. Local navigation links Notes, Solid to-dos, Verify content and Identity.
Inspector remains available in site navigation and document inspection actions.

Tool buttons share one style across demos and build guides. Primary actions keep an
opaque fill and the same foreground through hover and press; selected rows and navigation
keep their accent on hover. Neutral controls use surface states. Tool panels use 1px structural borders, 0–2px corners and tonal surface tiers. Existing
copy, labels, warnings and tool behavior remain the source of truth. Design labels
and the hero technical specification describe the stack without changing its contracts;
Concord developer details link to its published package and source. Branding uses
`ternent`; domain names and email addresses remain unchanged.

Library colours identify architecture blocks, package sections, menu icons and package
markers in build guides. Tool pages retain the neutral site palette. Guides have a short entrance
transition; the Notes head ID briefly acknowledges a successfully verified commit.
Initial loading, staging, failed saves and reader changes do not trigger that feedback.
Both animations are disabled for reduced motion.

Run `pnpm dev` or preview the production build. Check these flows in light and dark
mode at desktop and narrow widths. Browser, visual and accessibility review remains
manual; the automated checks do not establish these results.

1. Open the homepage and use each package action and the Tools menu. Confirm section
   navigation, prepared Inspector focus, standalone tool chrome and keyboard focus.
   Resize the homepage around 1280, 1920 and 2560 pixels: header, hero, section grids,
   flow, architecture frame and footer should use the available width with growing
   padding and bounded text sizes. Paragraphs should stay readable. Navigate to a
   tool and confirm the workspace also uses the available width with fluid gutters.
   Check the unboxed architecture diagram on the default page canvas with its theme-coloured 64px grid, the
   integration email action and the text-only Ternent name in the footer.
   Check Notes and Solid sidebar widths, Identity create/recover/unlock forms, and
   Seal's editor/result split. Return to the homepage and check both themes and the
   narrow-screen menu. Inspector keeps its own compact viewport sizing throughout.
2. Open Examples while its document is generating, then try every reader and collection.
   Start a new note: saving stays disabled for blank or whitespace-only title/content.
   Fill both fields to enable it, then repeat with auto-commit off for Stage change.
   Open an existing note: the action stays disabled until it changes. Clear either field
   to block the edit, and undo the change to restore the saved content and disabled action.
   Check the visible note list, reader selector, collection tabs, protected empty states and
   read-only editor controls. Grant Bob Alice's notebook key: historical notes become readable while
   editing stays disabled. Stage a change with auto-commit off; reader/collection changes
   and grants stay disabled. Inspect and export committed history, return to the draft,
   then try Commit and Discard. Keep unfinished editor text while navigating between tools.
   If saving fails, keep the editor content, review current committed history in Inspector,
   then return before retrying. The history refresh must finish before writing resumes.
3. Open an exported document in Inspector and visit every view, filter entries, follow
   commit links and recheck. Open a tampered copy: untrusted records remain browsable,
   verified IDs/head are unavailable and application replay is not run. Try malformed
   JSON, an older/unknown Ledger version, ordinary JSON, an oversized file and a multiple
   file drop. Confirm the relevant error/unsupported state, original source/download,
   retained previous file on failed opens and empty state after Close.
4. Create an identity, check password confirmation errors and recovery-word confirmation,
   then lock/reload, try a wrong password and unlock. Repeat with authenticator enabled,
   checking a wrong code. Recover with saved words and compare the public key. Confirm
   busy/disabled states and that the page remains responsive during passphrase work.
5. Open Seal and wait for initial verification. Edit the text: the prior result clears.
   Verify the changed content: its hash fails while the original proof signature passes.
   Restore and verify again, then navigate away and back to confirm session preservation.
6. Open help with hover, keyboard focus and a tap. Check Escape and moving focus away,
   readable placement near screen edges, and that help never hides a required result or warning.
   Open the document structure, raw entry, commit and Seal proof disclosures. Document
   structure starts open for both ordinary JSON and signed files. Confirm each Inspector
   panel scrolls independently while header, view navigation, diagnostics and status stay
   in the viewport. Switch diagnostics between findings, trust and inspection help;
   collapse and reopen it. Check narrow widths and short viewport heights. Leave Identity partway through password setup,
   visit another tool and return: the setup and phrase must remain intact.
7. Open Tools with mouse, keyboard and touch. Check all five descriptions, one current
   tool highlight, Escape focus return and the narrow-screen menu. On each tool, open
   Build with this, expand its code and brief, copy each action, follow its API links and
   close with Escape or Back to the demo. Try clipboard permission denied/unavailable:
   code and brief should become selectable with useful feedback. Keep a Notes draft,
   an Inspector file, edited Seal content and unfinished Identity setup while opening
   and closing each guide. Confirm each survives, with no current data in the brief.
8. Check primary actions on the homepage and all tools at rest, hover, press and keyboard
   focus in both themes. Purple fills must remain opaque and labels readable. Compare
   neutral actions, quiet copy buttons, the expanded Build with this action, help and
   close controls. Hover the selected note, history record, JSON node and navigation item:
   each must retain its selection cue. Trigger disabled controls through an empty note
   title, staged work and busy Identity forms; hovering must not show an enabled state.
   At narrow widths, check wrapped controls and focus outlines near panel edges. With
   reduced motion enabled, colour changes should happen without transition effects.
9. Open the Tools menu and each build guide in both themes. Confirm library colours
   stay on the small icons and package markers, with neutral page backgrounds. Open
   and close a guide while keeping a draft. Save a note or commit staged work and watch
   the head ID briefly acknowledge the new commit. Initial load, staging and changing
   readers should not show that acknowledgement. Repeat with reduced motion enabled:
   the feedback remains functional with no entrance or commit animation.

## Editing the website

| Area                                | Files                                                            |
| ----------------------------------- | ---------------------------------------------------------------- |
| Landing copy and sections           | `src/routes/home/RouteHome.vue`                                  |
| Architecture diagram                | `src/routes/home/ArchitectureMap.vue`                            |
| Header, footer and section tracking | `src/App.vue`                                                    |
| Tool navigation                     | `src/components/HeaderTools.vue`, `src/app/config/tools.ts`      |
| Build guides and runnable examples  | `src/components/BuildGuidePanel.vue`, `src/modules/build-guides` |
| Route paths and subdomain mappings  | `src/routes/home/navigation.ts`                                  |
| Examples                            | `src/modules/examples`, `src/routes/home/RouteExamples.vue`      |
| Local identity                      | `src/modules/demo-identity`, `src/routes/demo/identity`          |
| Site palettes and styles            | `src/themes.css`, `src/style.css`, `src/story.css`               |
| App metadata and package pins       | `src/app/config/app.config.ts`, `src/app/config/packages.ts`     |
| Titles and canonical URLs           | `src/app/config/page-seo.ts`                                     |
| Static build and PWA                | `vite.config.ts`, `scripts/verify-dist.mjs`                      |

## Hosting

GitHub Actions runs one `pnpm check` job on pull requests and `main`. Cloudflare
Workers Builds installs the frozen lockfile, runs `pnpm build`, then uploads `dist/`.
Wrangler uses `wrangler.jsonc` for an assets-only deployment with clean HTML URLs
and HTTP 404 responses for missing resources. It does not detect a framework or
rebuild the site. No Cloudflare Vite plugin or server Worker is needed.

Use these Workers Builds settings with the repository root as the root directory:

| Setting         | Production                                      | Staging                                              |
| --------------- | ----------------------------------------------- | ---------------------------------------------------- |
| Worker          | `ternentdotdev`                                 | `staging`                                            |
| Build command   | `pnpm build`                                    | `pnpm build`                                         |
| Deploy command  | `npx wrangler@4.168.0 deploy --env ""`          | `npx wrangler@4.168.0 deploy --env staging`          |
| Preview command | `npx wrangler@4.168.0 versions upload --env ""` | `npx wrangler@4.168.0 versions upload --env staging` |

Check the deployment configuration without publishing:

```sh
npx wrangler@4.168.0 deploy --env "" --dry-run
npx wrangler@4.168.0 deploy --env staging --dry-run
```

`vercel.json` retains that host's clean URLs, security headers and service-worker
revalidation. Both hosts serve the generated HTML for supported and legacy routes
without a catch-all homepage rewrite. Other hosts need equivalent handling.
Publishing the live site is a separate review action.

The suite subdomains (`identity`, `armour`, `seal`, `ledger`, `concord`) replace their
root URLs with the matching route on `https://ternent.dev`. Explicit paths, queries
and hashes carry across; localhost and preview hosts are untouched. This redirect
runs before rendering. Initial navigation preserves direct section links and saved
scroll positions without a visible jump.

The production service worker precaches site assets and generated pages. Clean page
URLs use network-first navigation, so a normal refresh requests the current release
instead of serving precached HTML. When offline, navigation uses the previously visited
page or its generated HTML from the precache, then the offline page if neither exists.
Unknown online navigation requests retain the server's HTTP 404 response.
The worker checks for updates on registration; activating an update does not reload
open tools or interrupt their in-memory work. There is no live update polling or reload
prompt. Offline availability depends on the browser's existing cache.
`src/sw.ts` registers navigation before Workbox's precache route. Vite PWA injects
the generated asset manifest into that worker; Workbox packages use the same exact
versions as the build toolchain.

After deploying a reviewed build, check that `/llms.txt` returns Markdown and both
`/.well-known/ard.json` and `/.well-known/ai-catalog.json` return matching JSON. Request
a nonexistent page and asset and confirm HTTP 404, including a navigation request
with `Accept: text/html`. Open `/examples/solid`, `/inspect/history` and the legacy
`/playground/history` link directly, then move between tools with unfinished work.
With a service worker installed, repeat the missing-page check and confirm that
cached supported pages still open offline. Browser verification remains manual.
For a release check, open a tool in the current build, then publish the reviewed build
through the normal release process. The open tool must keep its work and show no
reload prompt. Refresh normally on desktop and mobile: the new release must load
without clearing site data or using a hard reload. Reconnect after an offline refresh
and repeat to confirm that the network version replaces the cached page.

To check HTTP responses against the exact local build without a browser, start the
Cloudflare assets runtime, then run the HTTP regression checks in another terminal:

```sh
npx wrangler@4.168.0 dev --local --ip 127.0.0.1 --port 8789 --env ""
pnpm test:http http://127.0.0.1:8789
```
