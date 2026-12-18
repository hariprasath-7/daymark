export const TAG_NAME_MAX_LENGTH = 50;

/** Match the backend's display-name normalization. */
export function normalizeTagName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function validateTagName(value: string): string | null {
  const normalized = normalizeTagName(value);

  if (!normalized) return "Tag name is required.";
  if (normalized.length > TAG_NAME_MAX_LENGTH) {
    return `Tag name must be ${TAG_NAME_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}
