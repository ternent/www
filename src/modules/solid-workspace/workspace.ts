import { createContainerAt, FetchError } from "@inrupt/solid-client";
import { readDirectory } from "./directory";
import { folderUrl } from "./location";

export type SolidWorkspace = { url: string; name: string };
export const markerFilenames = [".concord.json", ".ternent.json"] as const;
export const markerFilename = markerFilenames[0];

export function workspaceHome(pod: string): string {
  return new URL("concord/", folderUrl(pod)).href;
}

function workspaceName(value: string): string {
  const name = value.trim();
  if (!name || name.length > 80 || /[\p{Cc}/\\]/u.test(name))
    throw new Error("Use a workspace name of 1–80 characters without folder paths.");
  return name;
}

export function workspaceUrl(pod: string, name: string): string {
  const slug = workspaceName(name)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  if (!slug) throw new Error("Include a letter or number in the workspace name.");
  return new URL(`${encodeURIComponent(slug)}/`, workspaceHome(pod)).href;
}

export async function readWorkspace(
  url: string,
  fetchDocument: typeof fetch,
): Promise<SolidWorkspace | null> {
  const root = folderUrl(url);
  for (const filename of markerFilenames) {
    const response = await fetchDocument(new URL(filename, root), { cache: "no-store" });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`Could not read workspace details (${response.status}).`);
    let marker;
    try {
      marker = await response.json();
    } catch {
      throw new Error("This workspace has invalid details.");
    }
    if (
      !["concord-workspace", "ternent-workspace"].includes(marker?.format) ||
      marker.version !== 1 ||
      typeof marker.name !== "string"
    )
      throw new Error("This workspace format is not supported.");
    return { url: root, name: workspaceName(marker.name) };
  }
  return null;
}

export async function listWorkspaces(
  pod: string,
  fetchDocument: typeof fetch,
): Promise<SolidWorkspace[]> {
  const workspaces: SolidWorkspace[] = [];
  for (const home of [workspaceHome(pod), new URL("ternent/", folderUrl(pod)).href]) {
    let entries;
    try {
      entries = await readDirectory(home, fetchDocument);
    } catch (error) {
      if (error instanceof FetchError && error.statusCode === 404) continue;
      throw error;
    }
    for (const entry of entries.filter((entry) => entry.folder)) {
      const workspace = await readWorkspace(entry.url, fetchDocument);
      if (workspace) workspaces.push(workspace);
    }
  }
  return workspaces;
}

async function ensureContainer(url: string, fetchDocument: typeof fetch) {
  try {
    await createContainerAt(url, { fetch: fetchDocument });
  } catch (error) {
    if (!(error instanceof FetchError && error.statusCode === 412)) throw error;
    await readDirectory(url, fetchDocument);
  }
}

export async function createWorkspace(
  pod: string,
  name: string,
  fetchDocument: typeof fetch,
): Promise<SolidWorkspace> {
  const workspace = { url: workspaceUrl(pod, name), name: workspaceName(name) };
  const existing = await readWorkspace(workspace.url, fetchDocument);
  if (existing) return existing;
  await ensureContainer(workspaceHome(pod), fetchDocument);
  await ensureContainer(workspace.url, fetchDocument);
  const response = await fetchDocument(new URL(markerFilename, workspace.url), {
    method: "PUT",
    headers: { "Content-Type": "application/json", "If-None-Match": "*" },
    body: JSON.stringify({ format: "concord-workspace", version: 1, name: workspace.name }),
  });
  if (!response.ok && response.status !== 412)
    throw new Error(`Could not create workspace details (${response.status}).`);
  const stored = await readWorkspace(workspace.url, fetchDocument);
  if (!stored) throw new Error("Workspace details were not saved. Try again.");
  return stored;
}
