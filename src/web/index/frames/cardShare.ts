import { measure } from '~/web/components/measure';
import type { ArchetypeKey } from '../archetype';

type ShareRoute = 'image' | 'link' | 'copy' | 'message';

interface ShareAbilities {
  shareFiles: boolean;
  shareLinks: boolean;
  copy: boolean;
}

const shareRoutes = ({ shareFiles, shareLinks, copy }: ShareAbilities): ShareRoute[] => [
  ...(shareFiles ? (['image'] as const) : []),
  ...(shareLinks ? (['link'] as const) : []),
  ...(copy ? (['copy'] as const) : []),
  'message',
];

export interface ShareDevice {
  canShare?: (data?: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
}

const shared = (method: 'native' | 'copy') => measure('share', { method, content_type: 'card' });

export const browserDevice = (): ShareDevice => ({
  ...(typeof navigator.canShare === 'function' ? { canShare: (data) => navigator.canShare(data) } : {}),
  ...(typeof navigator.share === 'function'
    ? { share: (data) => navigator.share(data).then(() => shared('native')) }
    : {}),
  ...(navigator.clipboard?.writeText
    ? { writeText: (text) => navigator.clipboard.writeText(text).then(() => shared('copy')) }
    : {}),
});

const SHARE_MESSAGES: Record<ShareRoute, string> = {
  image: 'Card shared',
  link: 'Link shared',
  copy: 'Link copied',
  message: 'Copy the page link to share it',
};

export const cardFileName = (year: string, archetype: ArchetypeKey | null): string =>
  `rebased-${year}-${archetype ?? 'card'}.png`;

// A query or fragment can carry what only the reader should see, such as a sign-in code.
export const shareableUrl = (href: string): string => {
  const { origin, pathname } = new URL(href);
  return `${origin}${pathname}`;
};

interface ShareRequest {
  device: ShareDevice;
  image: Blob | null;
  fileName: string;
  url: string;
  year: string;
}

const cancelled = (error: unknown) => error instanceof Error && error.name === 'AbortError';

const filesFit = (device: ShareDevice, files: File[]) => {
  try {
    return Boolean(device.canShare?.({ files }));
  } catch {
    return false;
  }
};

export const shareCard = async ({ device, image, fileName, url, year }: ShareRequest): Promise<string> => {
  const title = `My Rebased ${year} card`;
  const files = image ? [new File([image], fileName, { type: 'image/png' })] : [];
  const routes = shareRoutes({
    shareFiles: Boolean(device.share) && files.length > 0 && filesFit(device, files),
    shareLinks: Boolean(device.share),
    copy: Boolean(device.writeText),
  });
  for (const route of routes) {
    try {
      if (route === 'image') await device.share?.({ title, text: title, files });
      if (route === 'link') await device.share?.({ title, text: title, url });
      if (route === 'copy') await device.writeText?.(url);
      return SHARE_MESSAGES[route];
    } catch (error) {
      if (cancelled(error)) return '';
    }
  }
  return SHARE_MESSAGES.message;
};
