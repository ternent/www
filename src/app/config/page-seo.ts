const origin = "https://ternent.dev";
export const siteDescription =
  "Open-source tools for local-first software with post-quantum signatures, hybrid encryption and portable signed history.";

export function pageSeo(path: string) {
  const examples = path === "/examples" || path.startsWith("/examples/");
  const demo = path.startsWith("/demo/");
  const inspector = path === "/inspect" || path.startsWith("/inspect/");
  const seal = path === "/examples/seal";
  const solid = path === "/examples/solid";
  const canonical = `${origin}${solid ? "/examples/solid" : inspector ? "/inspect" : seal ? "/examples/seal" : examples ? "/examples" : demo ? path : "/"}`;
  const title = solid
    ? "Your to-dos in Solid | ternent"
    : seal
      ? "Seal: verify a signed file | ternent"
      : inspector
        ? "Document inspector | ternent"
        : examples
          ? "Examples: rebuild from signed history | ternent"
          : demo
            ? "Local identity demo | ternent"
            : "Software built on signed history | ternent";
  const description = solid
    ? "Create a signed to-do list and save it in your Solid Pod. Open, edit, push and pull with your own identity."
    : seal
      ? "Verify a portable Seal proof locally, edit its file content and inspect the actual hash and signature results."
      : inspector
        ? "Inspect JSON and verify signed Ledger and Concord documents locally in your browser. Your file stays in your tab."
        : examples
          ? "Explore post-quantum signatures, hybrid encryption and replay in your browser. Rebuild readable signed history with Concord."
          : demo
            ? "Create a local signing and encryption identity, recover it with 24 words and unlock its encrypted browser backup."
            : siteDescription;

  return {
    title,
    link: [{ rel: "canonical", href: canonical }],
    meta: [
      { name: "description", content: description },
      { name: "robots", content: demo ? "noindex, follow" : "index, follow" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "ternent" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonical },
      { property: "og:image", content: `${origin}/social-preview.jpg` },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "ternent. Software built on signed history." },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: `${origin}/social-preview.jpg` },
      { name: "twitter:image:alt", content: "ternent. Software built on signed history." },
    ],
    script: [
      {
        type: "application/ld+json",
        innerHTML: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "ternent",
          url: `${origin}/`,
          description: siteDescription,
        }),
      },
    ],
  };
}
