import { getContainedResourceUrlAll, getSolidDataset } from "@inrupt/solid-client";
import { folderUrl, withinPod } from "./location";

export type DirectoryEntry = { url: string; name: string; folder: boolean };

function displayName(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function folderPath(root: string, folder: string) {
  const base = folderUrl(root);
  const target = folderUrl(folder);
  if (!withinPod(base, target)) throw new Error("Choose a folder inside the selected Pod.");
  const path = [{ url: base, name: "Workspace" }];
  let current = base;
  for (const segment of new URL(target).pathname
    .slice(new URL(base).pathname.length)
    .split("/")
    .filter(Boolean)) {
    current = new URL(`${segment}/`, current).href;
    path.push({ url: current, name: displayName(segment) });
  }
  return path;
}

export async function readDirectory(
  url: string,
  fetchDocument: typeof fetch,
): Promise<DirectoryEntry[]> {
  const dataset = await getSolidDataset(folderUrl(url), {
    fetch: (input, init) => fetchDocument(input, { ...init, cache: "no-store" }),
  });
  return getContainedResourceUrlAll(dataset)
    .map((value) => {
      const target = new URL(value);
      const folder = target.pathname.endsWith("/");
      const name = displayName(target.pathname.replace(/\/$/, "").split("/").pop() || target.host);
      return { url: target.href, name, folder };
    })
    .sort(
      (left, right) =>
        Number(right.folder) - Number(left.folder) || left.name.localeCompare(right.name),
    );
}
