import { describe, expect, it, vi } from 'vitest';
import { cardFileName, type SaveDevice, type ShareDevice, saveCard, shareableUrl, shareCard } from './sharing';

const png = new Blob(['png'], { type: 'image/png' });
const image = async () => png;

const request = (device: ShareDevice) => ({
  device,
  image,
  year: '2026',
  text: 'Rebased 2026 · @reader',
  url: 'https://rebased.example/reader',
});

const cancel = () => Promise.reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));

describe('shareCard', () => {
  it('shares the picture through the system sheet where the browser takes files', async () => {
    const share = vi.fn(async (_: ShareData) => {});

    expect(await shareCard(request({ canShare: () => true, share }))).toBe('Shared.');
    expect(share.mock.calls[0]?.[0].files?.[0]?.type).toBe('image/png');
  });

  it('shares the line and the link where the sheet takes no files', async () => {
    const share = vi.fn(async (_: ShareData) => {});

    expect(await shareCard(request({ canShare: () => false, share }))).toMatch(/line and the link/);
    expect(share.mock.calls[0]?.[0]).toMatchObject({ url: 'https://rebased.example/reader' });
  });

  it('copies the line where there is no sheet', async () => {
    const writeText = vi.fn(async () => {});

    expect(await shareCard(request({ writeText }))).toMatch(/Copied/);
    expect(writeText).toHaveBeenCalledWith('Rebased 2026 · @reader');
  });

  it('stops when the reader closes the sheet', async () => {
    const writeText = vi.fn(async () => {});

    expect(await shareCard(request({ canShare: () => true, share: cancel, writeText }))).toBe('Not shared.');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('says to save the image where nothing can share', async () => {
    expect(await shareCard(request({}))).toMatch(/Save the image instead/);
  });

  it('shares an address without its query or fragment', () => {
    expect(shareableUrl('https://rebased.example/reader?code=secret#top')).toBe('https://rebased.example/reader');
  });
});

const saver = (ios: boolean, opens = true) => {
  const device: SaveDevice = {
    ios,
    open: vi.fn(() => opens),
    download: vi.fn(),
    urlOf: () => 'blob:card',
    revoke: vi.fn(),
  };
  return device;
};

describe('saveCard', () => {
  it('downloads the picture on a desktop', async () => {
    const device = saver(false);

    expect(await saveCard(device, image, cardFileName('2026', '@reader'))).toBe('Saved to your downloads.');
    expect(device.download).toHaveBeenCalledWith('blob:card', 'rebased-2026-reader-card.png');
  });

  it('opens the picture to press and hold on iOS, or asks for pop-ups', async () => {
    expect(await saveCard(saver(true), image, 'card.png')).toMatch(/Press and hold/);
    expect(await saveCard(saver(true, false), image, 'card.png')).toMatch(/Allow pop-ups/);
  });

  it('says to screenshot when no picture could be drawn', async () => {
    expect(await saveCard(saver(false), async () => null, 'card.png')).toMatch(/Screenshot/);
  });
});
