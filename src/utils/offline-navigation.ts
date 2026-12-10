export async function offlineNavigation({ request }: { request: Request }): Promise<Response> {
  const page = new URL(request.url);
  page.search = "";
  page.hash = "";
  if (page.pathname === "/") page.pathname = "/index.html";
  else if (!page.pathname.endsWith(".html"))
    page.pathname = `${page.pathname.replace(/\/$/, "")}.html`;
  return (
    (await caches.match(page.href, { ignoreSearch: true })) ??
    (await caches.match(new URL("/offline.html", page).href, { ignoreSearch: true })) ??
    Response.error()
  );
}
