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
