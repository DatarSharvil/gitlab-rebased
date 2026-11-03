import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEASURED } from '~/web/components/measure';
import { browserDevice, cardFileName, type ShareDevice, shareableUrl, shareCard } from './cardShare';

const IMAGE = new Blob(['png'], { type: 'image/png' });
const URL_HERE = 'https://rebased.example/2026/';

const abort = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });

const device = (overrides: Partial<ShareDevice> = {}): ShareDevice & { shared: ShareData[]; copied: string[] } => {
  const shared: ShareData[] = [];
  const copied: string[] = [];
  return {
    shared,
    copied,
    canShare: undefined,
    share: undefined,
    writeText: undefined,
    ...overrides,
  };
};

const share = (reader: ShareDevice, overrides: Partial<Parameters<typeof shareCard>[0]> = {}) =>
  shareCard({ device: reader, image: IMAGE, fileName: 'x.png', url: URL_HERE, year: '2026', ...overrides });

const sharing = (data: ShareData, into: ShareData[]) => {
  into.push(data);
  return Promise.resolve();
};

describe('sharing the card', () => {
  it('shares the image as a file where the browser takes files', async () => {
    const reader = device();
    reader.canShare = (data) => Boolean(data?.files?.length);
    reader.share = (data) => sharing(data, reader.shared);
    const said = await share(reader, { fileName: 'rebased-2026-pioneer.png' });
    expect(said).toBe('Card shared');
    expect(reader.shared).toHaveLength(1);
    expect(reader.shared[0]?.files?.[0]?.name).toBe('rebased-2026-pioneer.png');
    expect(reader.shared[0]?.title).toBe('My Rebased 2026 card');
    expect(reader.shared[0]?.url).toBeUndefined();
  });

  it('shares the link where the browser shares but takes no files', async () => {
    const reader = device();
    reader.canShare = () => false;
    reader.share = (data) => sharing(data, reader.shared);
    const said = await share(reader);
    expect(said).toBe('Link shared');
    expect(reader.shared).toEqual([{ title: 'My Rebased 2026 card', text: 'My Rebased 2026 card', url: URL_HERE }]);
  });

  it('shares the link when the image could not be made', async () => {
    const reader = device();
    reader.canShare = () => true;
    reader.share = (data) => sharing(data, reader.shared);
    expect(await share(reader, { image: null })).toBe('Link shared');
  });

  it('copies the link without Web Share', async () => {
    const reader = device();
    reader.writeText = (text) => {
      reader.copied.push(text);
      return Promise.resolve();
    };
    expect(await share(reader)).toBe('Link copied');
    expect(reader.copied).toEqual([URL_HERE]);
  });

  it('asks the reader to copy the link when nothing else works', async () => {
    const reader = device({ writeText: () => Promise.reject(new Error('denied')) });
    expect(await share(reader)).toBe('Copy the page link to share it');
    expect(await share(device())).toBe('Copy the page link to share it');
  });

  it('falls back to the next route when one fails', async () => {
    const reader = device();
    reader.canShare = () => true;
    reader.share = (data) => (data.files ? Promise.reject(new Error('NotAllowed')) : sharing(data, reader.shared));
    expect(await share(reader)).toBe('Link shared');
    reader.share = () => Promise.reject(new Error('NotAllowed'));
    reader.writeText = () => Promise.resolve();
    expect(await share(reader)).toBe('Link copied');
  });

  it('says nothing when the reader cancels the share sheet', async () => {
    const reader = device();
    reader.canShare = () => true;
    reader.share = () => Promise.reject(abort());
    reader.writeText = (text) => {
      reader.copied.push(text);
      return Promise.resolve();
    };
    expect(await share(reader)).toBe('');
    expect(reader.copied).toEqual([]);
  });

  it('treats a canShare that throws as no file sharing', async () => {
    const reader = device();
    reader.canShare = () => {
      throw new TypeError('bad');
    };
    reader.share = (data) => sharing(data, reader.shared);
    expect(await share(reader)).toBe('Link shared');
  });
});

describe('the browser device', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('measures a share once it went through, and not a cancelled one', async () => {
    const measured: unknown[] = [];
    const document = new EventTarget();
    const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(abort());

    document.addEventListener(MEASURED, (event) => measured.push((event as CustomEvent).detail));
    vi.stubGlobal('document', document);
    vi.stubGlobal('navigator', { share, clipboard: { writeText: () => Promise.resolve() } });
    const reader = browserDevice();

    await reader.share?.({ url: URL_HERE });
    await reader.share?.({ url: URL_HERE }).catch(() => undefined);
    await reader.writeText?.(URL_HERE);

    expect(measured).toEqual([
      { name: 'share', params: { method: 'native', content_type: 'card' } },
      { name: 'share', params: { method: 'copy', content_type: 'card' } },
    ]);
  });
});

describe('the shared link', () => {
  it('is the page alone, without a query or fragment that could carry anything private', () => {
    expect(shareableUrl('https://rebased.example/2026/?code=secret&state=x#share')).toBe(
      'https://rebased.example/2026/',
    );
    expect(shareableUrl('https://group.gitlab.io/rebased/')).toBe('https://group.gitlab.io/rebased/');
  });
});

describe('the shared image', () => {
  it('is named for the year and the archetype', () => {
    expect(cardFileName('2026', 'pioneer')).toBe('rebased-2026-pioneer.png');
    expect(cardFileName('2026', null)).toBe('rebased-2026-card.png');
  });
});
