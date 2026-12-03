import { folderUrl } from "../solid-workspace/location";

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
