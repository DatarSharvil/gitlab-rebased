export const formatAvatarUrl = (avatarUrl: string | null, instanceUrl?: string) => {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('https://') || avatarUrl.startsWith('http://')) {
    return avatarUrl;
  }
  if (instanceUrl) {
    return `${instanceUrl}${avatarUrl}`;
  }
  return `https://gitlab.com${avatarUrl}`;
};

/**
 * An avatar the instance itself serves, or null. Anything else is derived from an address the
 * person never published: `config/gitlab.yml` builds the fallback URL from `sha256(email)`
 * against an admin-chosen host — gravatar.com, libravatar.org or any other — and its
 * `%{email}` placeholder can interpolate the address in the clear.
 */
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
