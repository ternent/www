export function folderUrl(value: string): string {
  const root = new URL(value);
  if (
    !/^https?:$/.test(root.protocol) ||
    root.username ||
    root.password ||
    root.search ||
    root.hash
  )
    throw new Error("Choose a valid Pod storage location.");
  if (!root.pathname.endsWith("/")) root.pathname += "/";
  return root.href;
}

export function withinPod(root: string, folder: string): boolean {
  try {
    const base = new URL(folderUrl(root));
    const target = new URL(folderUrl(folder));
    return base.origin === target.origin && target.pathname.startsWith(base.pathname);
  } catch {
    return false;
  }
}

export function listUrl(pod: string, filename: string): string {
  const root = folderUrl(pod);
  const name = filename.trim();
  const hasControl = Array.from(name).some(
    (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
  );
  if (!name || name === "." || name === ".." || /[/\\]/u.test(name) || hasControl)
    throw new Error("Use a filename without folder paths.");
  return new URL(encodeURIComponent(/\.json$/i.test(name) ? name : `${name}.json`), root).href;
}

export function listName(url: string): string {
  const filename = new URL(url).pathname.split("/").pop() || "To-dos";
  try {
    return decodeURIComponent(filename).replace(/\.json$/i, "") || "To-dos";
  } catch {
    return filename;
  }
}
