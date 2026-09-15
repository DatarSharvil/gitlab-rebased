/** Any other origin is built from `sha256(email)`, and `gitlab.yml`'s `%{email}` can put it in the clear. */
export const instanceAvatarUrl = (avatarUrl: string | null, instanceUrl: string): string | null => {
  if (!avatarUrl) return null;
  try {
    const instance = new URL(instanceUrl);
    const resolved = new URL(avatarUrl, instance);
    return resolved.origin === instance.origin ? resolved.href : null;
  } catch {
    return null;
  }
};
