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
