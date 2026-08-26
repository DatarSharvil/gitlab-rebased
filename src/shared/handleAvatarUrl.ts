/**
 * Turn an avatar URL from the GitLab API into one a browser can load.
 *
 * The API returns two shapes: an absolute URL (Gravatar, and self-hosted
 * instances) or a path relative to the instance root (`/uploads/...`). Only the
 * relative form needs a host prepended, so anything already absolute is returned
 * untouched.
 *
 * `instanceUrl` is only available to the CLI, which reads it from config. The
 * eleven call sites in the browser have no access to it and fall back to
 * gitlab.com — which is why the absolute check has to come first rather than
 * being conditional on `instanceUrl`.
 */
export const formatAvatarUrl = (avatarUrl: string | null, instanceUrl?: string) => {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith("https://") || avatarUrl.startsWith("http://")) {
    return avatarUrl;
  }
  if (instanceUrl) {
    return `${instanceUrl}${avatarUrl}`;
  }
  return `https://gitlab.com${avatarUrl}`;
};
