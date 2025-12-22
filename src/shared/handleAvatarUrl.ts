export const formatAvatarUrl = (avatarUrl: string | null, instanceUrl?: string) => {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('https://gitlab.com/')) {
    return avatarUrl;
  }
  if (avatarUrl.startsWith('https://secure.gravatar.com/avatar/')) {
    return avatarUrl;
  }
  if (instanceUrl && avatarUrl.startsWith(instanceUrl)) {
    return avatarUrl;
  }
  if (instanceUrl) {
    return `${instanceUrl}${avatarUrl}`;
  }
  return `https://gitlab.com${avatarUrl}`;
};
