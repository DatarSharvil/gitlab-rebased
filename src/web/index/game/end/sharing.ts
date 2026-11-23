// Ported from kit 2026-11-08: share and save the card (game.js 1294-1312).
import { formatFigure } from '../../../components/figureFormat';
import { type EndCard, STAT_LABELS, type StatKey } from './endCard';

export interface ShareDevice {
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  writeText?: (text: string) => Promise<void>;
}

export interface SaveDevice {
  ios: boolean;
  open: (url: string) => boolean;
  download: (url: string, name: string) => void;
  urlOf: (blob: Blob) => string;
  revoke: (url: string) => void;
}

export interface ShareRequest {
  device: ShareDevice;
  image: () => Promise<Blob | null>;
  year: string;
  text: string;
  url: string;
}

// A query or fragment can carry what only the reader should see, such as a sign-in code.
export const shareableUrl = (href: string): string => {
  const { origin, pathname } = new URL(href);
  return `${origin}${pathname}`;
};

export type CampaignSource = 'x' | 'share';

export const sharedLink = (href: string, year: string, source: CampaignSource): string => {
  const url = new URL(shareableUrl(href));
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', 'social');
  url.searchParams.set('utm_campaign', `rebased-${year}`);
  url.searchParams.set('utm_content', 'share-button');
  return url.toString();
};

export interface SharedCard {
  card: EndCard;
  picks: readonly StatKey[];
  href: string;
  visitor: boolean;
}

const PEOPLE = { own: 'people I built with', visitor: 'people they built with' } as const;

const headlineOf = ({ card, visitor }: SharedCard) => {
  if (!visitor) return `My ${card.year} on GitLab, rebased.${card.role ? ` Turns out I’m The ${card.role}.` : ''}`;
  return `${card.handle.replace(/^@/, '')}’s ${card.year} on GitLab, rebased${card.role ? `: The ${card.role}.` : '.'}`;
};

const highlightsOf = ({ card, picks, visitor }: SharedCard) => {
  const labels = { ...STAT_LABELS, people: PEOPLE[visitor ? 'visitor' : 'own'] };
  return picks.map((key) => `${formatFigure(card.stats[key])} ${labels[key]}`).join(' · ');
};

const postOf = (shared: SharedCard, link: string, hashtags: string) =>
  [headlineOf(shared), highlightsOf(shared), link, `@GitLab #Rebased${shared.card.year} #GitLab${hashtags}`].join(
    '\n\n',
  );

export const postText = (shared: SharedCard): string => {
  const { host, pathname } = new URL(shared.href);
  const whose = shared.visitor ? 'Their' : 'My';
  return postOf(
    shared,
    `${whose} whole year: ${host}${pathname}\nFind out yours at ${host}`,
    ' #GitLabRebased #DevOps',
  );
};

const postOnX = (shared: SharedCard) =>
  postOf(shared, `Find out yours: ${sharedLink(shared.href, shared.card.year, 'x')}`, '');

export type Platform = 'linkedin' | 'x';

const COMPOSERS: Record<Platform, (shared: SharedCard) => string> = {
  linkedin: (shared) => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(postText(shared))}`,
  x: (shared) => `https://x.com/intent/post?text=${encodeURIComponent(postOnX(shared))}`,
};

export const postAddress = (platform: Platform, shared: SharedCard): string => COMPOSERS[platform](shared);

export const cardFileName = (year: string, handle: string) => `rebased-${year}-${handle.replace(/^@/, '')}-card.png`;

const aborted = (error: unknown) => error instanceof Error && error.name === 'AbortError';

const fits = (device: ShareDevice, files: File[]) => {
  try {
    return Boolean(device.canShare?.({ files }));
  } catch {
    return false;
  }
};

export interface Shared {
  note: string;
  method?: 'native' | 'copy' | 'link';
}

const copied = (device: ShareDevice, text: string) =>
  device.writeText?.(text).then(
    () => true,
    () => false,
  ) ?? Promise.resolve(false);

export const copyLink = async (device: ShareDevice, shared: SharedCard): Promise<Shared> =>
  (await copied(device, sharedLink(shared.href, shared.card.year, 'share')))
    ? { note: 'Copied the link.', method: 'link' }
    : { note: 'Copying did not work here.' };

export const shareCard = async ({ device, image, year, text, url }: ShareRequest): Promise<Shared> => {
  const title = `Rebased ${year}`;
  // Safari allows a clipboard write only within the click that asked for it.
  const copying = device.share ? copied(device, text) : Promise.resolve(false);
  try {
    if (device.share) {
      const blob = await image();
      const files = blob ? [new File([blob], `rebased-${year}-card.png`, { type: 'image/png' })] : [];
      if (files.length && fits(device, files)) {
        await device.share({ files, title, text });
        return {
          note: (await copying) ? 'Shared. The post text is on your clipboard too.' : 'Shared.',
          method: 'native',
        };
      }
      await device.share({ title, text, url });
      return { note: 'Shared the post text and the link. Save image for the picture.', method: 'native' };
    }
  } catch (error) {
    if (aborted(error))
      return { note: (await copying) ? 'Not shared. The post text is on your clipboard.' : 'Not shared.' };
  }
  if (await copied(device, text)) {
    return { note: 'Copied the post text to the clipboard. Save image for the picture.', method: 'copy' };
  }
  return { note: 'Sharing is not available here. Save the image instead.' };
};

const REVOKE_AFTER_MS = 60_000;

export const saveCard = async (device: SaveDevice, image: () => Promise<Blob | null>, name: string) => {
  try {
    const blob = await image();
    if (!blob) throw new Error('no image');
    const url = device.urlOf(blob);
    setTimeout(() => device.revoke(url), REVOKE_AFTER_MS);
    if (device.ios) {
      return device.open(url)
        ? 'Opened the card. Press and hold the image to save it to Photos.'
        : 'Allow pop-ups to open the card, then press and hold it to save.';
    }
    device.download(url, name);
    return 'Saved to your downloads.';
  } catch {
    return 'Saving did not work here. Screenshot the card instead.';
  }
};

export const browserShareDevice = (): ShareDevice => ({
  ...(typeof navigator.canShare === 'function' ? { canShare: (data) => navigator.canShare(data) } : {}),
  ...(typeof navigator.share === 'function' ? { share: (data) => navigator.share(data) } : {}),
  ...(navigator.clipboard?.writeText ? { writeText: (text) => navigator.clipboard.writeText(text) } : {}),
});

export const browserSaveDevice = (): SaveDevice => ({
  ios: /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
  open: (url) => Boolean(window.open(url, '_blank')),
  download: (url, name) => {
    const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  },
  urlOf: (blob) => URL.createObjectURL(blob),
  revoke: (url) => URL.revokeObjectURL(url),
});
