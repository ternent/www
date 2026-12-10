import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve, sep } from "node:path";
import { runInNewContext } from "node:vm";

const root = resolve(process.argv[2] ?? "dist");
const origin = "https://ternent.dev";
function localFile(url) {
  const parsed = new URL(url, `${origin}/`);
  assert.equal(parsed.origin, origin, `Unexpected external precache URL: ${url}`);
  const file = resolve(root, `.${decodeURIComponent(parsed.pathname)}`);
  assert.ok(file.startsWith(`${root}${sep}`), `Asset is outside the build: ${url}`);
  assert.ok(existsSync(file), `Build is missing required asset: ${url}`);
  return file;
}

const manifestPath = localFile("/manifest.webmanifest");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
assert.ok(manifest.name && manifest.start_url, "Manifest must name the app and its start URL");
for (const icon of manifest.icons) localFile(icon.src);

const llms = readFileSync(localFile("/llms.txt"), "utf8");
assert.match(llms, /^# .+/m, "llms.txt must have a Markdown title");
assert.ok(!/<(?:!doctype|html)\b/i.test(llms), "llms.txt must not contain an HTML fallback");
const discoveryLinks = [...llms.matchAll(/\[[^\]]+\]\((https:\/\/ternent\.dev\/[^)]*)\)/g)];
assert.ok(discoveryLinks.length, "llms.txt must link to the site's resources");
for (const [, url] of discoveryLinks) {
  const path = new URL(url).pathname;
  localFile(path === "/" ? "/index.html" : `${path}.html`);
}
const catalog = JSON.parse(readFileSync(localFile("/.well-known/ard.json"), "utf8"));
assert.equal(catalog.specVersion, "1.0", "The catalog must support legacy Lighthouse clients");
assert.ok(Array.isArray(catalog.entries), "The ARD manifest must declare its entries");
assert.deepEqual(
  JSON.parse(readFileSync(localFile("/.well-known/ai-catalog.json"), "utf8")),
  catalog,
  "Legacy and current agent discovery must describe the same resources",
);

const sitemap = readFileSync(localFile("/sitemap.xml"), "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.equal(new Set(sitemapUrls).size, sitemapUrls.length, "Sitemap URLs must be unique");
const canonicalUrls = new Set();

const worker = readFileSync(localFile("/sw.js"), "utf8");
assert.ok(
  !/createHandlerBoundToURL\(["']\/?index\.html["']\)/.test(worker),
  "The service worker must not replace missing resources with the homepage",
);
assert.ok(!worker.includes("self.__WB_MANIFEST"), "The worker manifest must be injected");
const precacheMatch = worker.match(/\[(?:\{(?=[^{}]*"url":)[^{}]*\},?)+\]/);
assert.ok(precacheMatch, "The service worker must include its injected precache manifest");
const precache = JSON.parse(precacheMatch[0]);
assert.ok(precache?.length, "Service worker must declare its precache");
for (const entry of precache) localFile(typeof entry === "string" ? entry : entry.url);
for (const file of readdirSync(root, { recursive: true }).filter(
  (file) => file.endsWith(".html") && file !== "offline.html",
)) {
  const html = readFileSync(resolve(root, file), "utf8");
  const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/)?.[1];
  assert.ok(canonical, `${file} must have a canonical URL`);
  if (!/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/.test(html)) {
    canonicalUrls.add(canonical);
  }
  for (const [relation, href] of [
    ["ard", "/.well-known/ard.json"],
    ["ai-catalog", "/.well-known/ai-catalog.json"],
    ["describedby", "/llms.txt"],
  ]) {
    assert.ok(html.includes(`rel="${relation}" href="${href}"`), `${file} must link to ${href}`);
  }
  if (/^(inspect|examples)(?:\/|\.html$)/.test(file)) {
    const css = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)/g)]
      .map((match) => readFileSync(localFile(match[1]), "utf8"))
      .join("\n");
    const base = css.search(/\.document-workbench\s*\{/);
    assert.ok(base >= 0, `${file} must include shared workbench styles`);
    assert.ok(css.includes("--ink:var(--ui-fg)"), `${file} must include workbench theme bindings`);
    for (const match of css.matchAll(/url\(["']?(\/fonts\/[^)"']+)["']?\)/g)) localFile(match[1]);
    if (/^inspect(?:\/|\.html$)/.test(file)) {
      assert.ok(html.includes("inspector-shell"), `${file} must render the standalone shell`);
      assert.ok(html.includes("workbench-header"), `${file} must render compact tool chrome`);
      assert.ok(!html.includes('class="site-header"'), `${file} must omit the marketing header`);
      assert.ok(
        css.includes("height:100dvh"),
        `${file} must include the viewport height constraint`,
      );
      assert.ok(
        css.includes("overscroll-behavior:contain"),
        `${file} must contain independent panel scrolling`,
      );
    }
    const override = css.search(
      /\.(?:inspector-page \.inspector|examples-page \.examples)-workbench/,
    );
    if (override >= 0) {
      assert.ok(base < override, `${file} must load workbench styles before page overrides`);
    }
  }
  const links = html.match(/<link\b[^>]*rel=["']manifest["'][^>]*>/g) ?? [];
  assert.equal(links.length, 1, `${file} must have one manifest link`);
  assert.ok(
    !/__APP_(STORY|SUBDOMAIN)_PATHS__/.test(html),
    `${file} has unresolved navigation config`,
  );
  const redirect = html.match(/<script\b[^>]*data-subdomain-redirect[^>]*>([\s\S]*?)<\/script>/);
  const position = html.match(/<script\b[^>]*data-initial-position[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(redirect && position, `${file} must include both initial navigation scripts`);
  assert.ok(
    redirect.index < html.indexOf("<body"),
    `${file} must redirect before rendering content`,
  );
  assert.ok(
    position.index > html.indexOf("</main>"),
    `${file} must position after rendering page content`,
  );
  for (const match of [redirect, position]) {
    assert.ok(
      !/\b(?:async|defer|type=)/.test(match[0].split(">")[0]),
      `${file} must position before deferred app scripts`,
    );
  }
  let redirectedTo;
  runInNewContext(redirect[1], {
    URL,
    window: {
      location: {
        href: "https://concord.ternent.dev/",
        replace(url) {
          redirectedTo = url;
        },
      },
    },
  });
  assert.equal(
    redirectedTo,
    `${origin}/concord`,
    `${file} must redirect suite hosts without the app bundle`,
  );
  const calls = [];
  runInNewContext(position[1], {
    window: {
      location: { pathname: "/concord" },
      history: { state: { scroll: { left: 0, top: 640 } } },
      scrollTo(value) {
        calls.push(value);
      },
    },
    document: {
      documentElement: {
        style: {
          removeProperty(value) {
            calls.push(value);
          },
        },
      },
    },
  });
  assert.equal(calls[0]?.top, 640, `${file} must restore the saved position`);
  assert.equal(calls[0]?.behavior, "instant", `${file} must position without animating`);
  assert.equal(calls[1], "visibility", `${file} must reveal content after positioning`);
}
assert.deepEqual(
  [...new Set(sitemapUrls)].sort(),
  [...canonicalUrls].sort(),
  "The sitemap must include every indexable canonical page and omit aliases and noindex pages",
);
for (const url of sitemapUrls) {
  const path = new URL(url).pathname;
  const html = readFileSync(localFile(path === "/" ? "/index.html" : `${path}.html`), "utf8");
  assert.ok(html.includes(`rel="canonical" href="${url}"`), `${url} must be self-canonical`);
}
console.log(
  `Verified discovery files, ${sitemapUrls.length} sitemap URLs, manifest, icons and ${precache.length} precached assets.`,
);
