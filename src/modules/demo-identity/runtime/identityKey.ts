export function shortIdentityKey(value: string): string {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return "";
  }

  if (normalized.length <= 28) {
    return normalized;
  }

  return `${normalized.slice(0, 16)}...${normalized.slice(-8)}`;
}
