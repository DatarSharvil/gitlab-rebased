// Ported from kit 2026-11-08: share and save the card (game.js 1294-1312).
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

export const cardFileName = (year: string, handle: string) => `rebased-${year}-${handle.replace(/^@/, '')}-card.png`;

const aborted = (error: unknown) => error instanceof Error && error.name === 'AbortError';

const fits = (device: ShareDevice, files: File[]) => {
  try {
    return Boolean(device.canShare?.({ files }));
  } catch {
    return false;
  }
};

export const shareCard = async ({ device, image, year, text, url }: ShareRequest): Promise<string> => {
  const title = `Rebased ${year}`;
  try {
    const blob = device.share ? await image() : null;
    const files = blob ? [new File([blob], `rebased-${year}-card.png`, { type: 'image/png' })] : [];
    if (device.share && files.length && fits(device, files)) {
      await device.share({ files, title, text });
      return 'Shared.';
    }
    if (device.share) {
      await device.share({ title, text, url });
      return 'Shared the line and the link. Save image for the picture.';
    }
  } catch (error) {
    if (aborted(error)) return 'Not shared.';
  }
  try {
    if (!device.writeText) throw new Error('no clipboard');
    await device.writeText(text);
    return 'Copied the card’s line to the clipboard. Save image for the picture.';
  } catch {
    return 'Sharing is not available here. Save the image instead.';
  }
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
