import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8789");
const root = resolve("dist");

for (const file of readdirSync(root, { recursive: true }).filter((file) =>
  file.endsWith(".html"),
)) {
  const path = file === "index.html" ? "/" : `/${file.replace(/\.html$/, "")}`;
  const response = await fetch(new URL(path, base), { redirect: "manual" });
  assert.equal(response.status, 200, `${path} must serve its generated page`);
  assert.equal(
    await response.text(),
    readFileSync(resolve(root, file), "utf8"),
    `${path} must serve its own HTML rather than a homepage fallback`,
  );
}

for (const [path, contentType] of [
  ["/llms.txt", /^text\/(?:plain|markdown)\b/],
  ["/.well-known/ard.json", /^application\/json\b/],
  ["/.well-known/ai-catalog.json", /^application\/json\b/],
  ["/sitemap.xml", /^(?:application|text)\/xml\b/],
]) {
  const response = await fetch(new URL(path, base), { redirect: "manual" });
  assert.equal(response.status, 200, `${path} must be available`);
  assert.match(response.headers.get("content-type") ?? "", contentType, `${path} content type`);
  assert.equal(await response.text(), readFileSync(resolve(root, `.${path}`), "utf8"));
}

for (const path of [
  "/__missing_seo_page__",
  "/inspect/__missing_seo_page__",
  "/examples/__missing_seo_page__",
  "/assets/__missing_seo_asset__.js",
  "/__missing_seo_file__.txt",
  "/.well-known/__missing_seo_catalog__.json",
]) {
  for (const accept of ["*/*", "text/html"]) {
    const response = await fetch(new URL(path, base), {
      redirect: "manual",
      headers: { Accept: accept, "Sec-Fetch-Mode": accept === "text/html" ? "navigate" : "cors" },
    });
    assert.equal(response.status, 404, `${path} (${accept}) must return HTTP 404`);
    await response.arrayBuffer();
  }
}

console.log(
  `Verified generated pages, discovery content types and missing-resource 404s at ${base.origin}.`,
);
