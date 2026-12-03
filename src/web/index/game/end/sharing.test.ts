import { describe, expect, it, vi } from 'vitest';
import { lookOf } from './archetypeLooks';
import type { EndCard } from './endCard';
import {
  bannerMarkdown,
  cardFileName,
  cardsMarkdown,
  copyLink,
  copyMarkdown,
  postAddress,
  postText,
  type SaveDevice,
  type ShareDevice,
  saveCard,
  shareableUrl,
  shareCard,
  sharedLink,
} from './sharing';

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
  it('shares the picture and the post text through the system sheet, and copies the text for an app that drops it', async () => {
    const share = vi.fn(async (_: ShareData) => {});
    const writeText = vi.fn(async () => {});

    expect(await shareCard(request({ canShare: () => true, share, writeText }))).toEqual({
      note: 'Shared. The post text is on your clipboard too.',
      method: 'native',
    });
    expect(share.mock.calls[0]?.[0].files?.[0]?.type).toBe('image/png');
    expect(share.mock.calls[0]?.[0].text).toBe('Rebased 2026 · @reader');
    expect(writeText).toHaveBeenCalledWith('Rebased 2026 · @reader');
  });

  it('shares the post text and the link where the sheet takes no files', async () => {
    const share = vi.fn(async (_: ShareData) => {});

    expect(await shareCard(request({ canShare: () => false, share }))).toEqual({
      note: 'Shared the post text and the link. Save image for the picture.',
      method: 'native',
    });
    expect(share.mock.calls[0]?.[0]).toMatchObject({ url: 'https://rebased.example/reader' });
  });

  it('copies the post text where there is no sheet', async () => {
    const writeText = vi.fn(async () => {});

    expect(await shareCard(request({ writeText }))).toEqual({
      note: 'Copied the post text to the clipboard. Save image for the picture.',
      method: 'copy',
    });
    expect(writeText).toHaveBeenCalledWith('Rebased 2026 · @reader');
  });

  it('stops when the reader closes the sheet, saying the post text is already on the clipboard', async () => {
    const writeText = vi.fn(async () => {});

    expect(await shareCard(request({ canShare: () => true, share: cancel, writeText }))).toEqual({
      note: 'Not shared. The post text is on your clipboard.',
    });
    expect(writeText).toHaveBeenCalledWith('Rebased 2026 · @reader');
  });

  it('stops without mentioning the clipboard where copying failed', async () => {
    const writeText = async () => Promise.reject(new Error('denied'));

    expect(await shareCard(request({ canShare: () => true, share: cancel, writeText }))).toEqual({
      note: 'Not shared.',
    });
  });

  it('says to save the image where nothing can share', async () => {
    expect((await shareCard(request({}))).note).toMatch(/Save the image instead/);
  });

  it('shares an address without its query or fragment', () => {
    expect(shareableUrl('https://rebased.example/reader?code=secret#top')).toBe('https://rebased.example/reader');
  });
});

const card: EndCard = {
  readOn: 'code',
  year: '2026',
  handle: '@reader',
  archetype: 'engine',
  look: lookOf('engine'),
  role: 'Engine',
  tag: 'Streak keeper',
  serial: '1234',
  since: 'since Jan 5 · 200 active days',
  stats: {
    mrs: 1471,
    reviews: 382,
    people: 50,
    contrib: 2000,
    days: 200,
    projects: 7,
    comments: 640,
    approvals: 95,
    issues: 12,
  },
  monthly: null,
  changes: 1853,
  sample: false,
};

const shared = {
  card,
  picks: ['mrs', 'reviews', 'people'] as const,
  href: 'https://rebased.example/reader/2026?code=a1',
};

describe('postText', () => {
  it('tells the reader’s own year, links their page, and tags GitLab', () => {
    expect(postText({ ...shared, visitor: false })).toBe(
      [
        'My 2026 on GitLab, rebased. Turns out I’m The Engine.',
        '',
        '1,471 merge requests · 382 reviews · 50 people I built with',
        '',
        'My whole year: rebased.example/reader/2026',
        'Play through your year and find out what kind of builder you are: rebased.example',
        '',
        '@GitLab #Rebased2026',
      ].join('\n'),
    );
  });

  it('tells a visitor’s share of someone else’s card in the third person, naming them without an @', () => {
    const text = postText({ ...shared, visitor: true });

    expect(text).toMatch(/^reader’s 2026 on GitLab, rebased: The Engine\.\n\n/);
    expect(text).toContain('50 people they built with');
    expect(text).toContain(
      'Their whole year: rebased.example/reader/2026\nPlay through your year and find out what kind of builder you are: rebased.example',
    );
    expect(text).not.toContain('@reader');
  });

  it('tells the three facts of a private year in place of numbers', () => {
    const facts = [
      { label: 'joined', value: 'Nov 2024', said: 'joined Nov 2024' },
      { label: 'on gitlab', value: 'Year three', said: 'year three on GitLab' },
      { label: 'awarded', value: 'Docs hero', said: 'awarded Docs hero' },
    ];
    const text = postText({ ...shared, picks: [], card: { ...card, facts }, visitor: false });

    expect(text).toContain('\n\njoined Nov 2024 · year three on GitLab · awarded Docs hero\n\n');
  });
});

describe('postText of a collaboration card', () => {
  const worked = {
    ...shared,
    card: { ...card, readOn: 'collaboration' as const },
    picks: ['comments', 'approvals', 'people'] as const,
  };

  it('shares the comments, approvals and the people the reader worked with', () => {
    expect(postText({ ...worked, visitor: false })).toContain('640 comments · 95 approvals · 50 people I worked with');
    expect(postText({ ...worked, visitor: true })).toContain('50 people they worked with');
  });
});

describe('postAddress', () => {
  it('opens LinkedIn’s composer with the post text, its spaces encoded as %20', () => {
    const address = postAddress('linkedin', { ...shared, visitor: false });

    expect(address).toMatch(/^https:\/\/www\.linkedin\.com\/feed\/\?shareActive=true&text=My%202026%20on%20GitLab/);
    expect(new URL(address).searchParams.get('text')).toBe(postText({ ...shared, visitor: false }));
  });

  it('opens X’s composer with the campaign link and the campaign hashtag', () => {
    const address = postAddress('x', { ...shared, visitor: false });

    expect(address).toMatch(/^https:\/\/x\.com\/intent\/post\?text=My%202026/);
    expect(new URL(address).searchParams.get('text')).toBe(
      [
        'My 2026 on GitLab, rebased. Turns out I’m The Engine.',
        '',
        '1,471 merge requests · 382 reviews · 50 people I built with',
        '',
        'Play through your year and find out what kind of builder you are: https://rebased.example/reader/2026?utm_source=x&utm_medium=social&utm_campaign=rebased-2026&utm_content=share-button',
        '',
        '@GitLab #Rebased2026',
      ].join('\n'),
    );
  });

  it('fits X’s 280 characters, which count a link as 23', () => {
    const longest = { ...shared, card: { ...card, role: 'Refactorer' }, visitor: false };
    const text = new URL(postAddress('x', longest)).searchParams.get('text') ?? '';

    expect(text.replace(/https:\/\/\S+/, 'x'.repeat(23)).length).toBeLessThanOrEqual(280);
  });
});

describe('copyLink', () => {
  it('copies the page address with the campaign parameters for a copied link', async () => {
    const writeText = vi.fn(async () => {});

    expect(await copyLink({ writeText }, { ...shared, visitor: false })).toEqual({
      note: 'Copied the link.',
      method: 'link',
    });
    expect(writeText).toHaveBeenCalledWith(
      'https://rebased.example/reader/2026?utm_source=share&utm_medium=social&utm_campaign=rebased-2026&utm_content=share-button',
    );
  });

  it('says so where the clipboard refuses', async () => {
    expect(await copyLink({ writeText: async () => Promise.reject(new Error('denied')) }, { ...shared, visitor: false })).toEqual({ note: 'Copying did not work here.' }); // biome-ignore format: one case a line
  });
});

describe('the Markdown a profile README embeds', () => {
  it('links the contributor banner, with the card where the reader picked, to their contributor profile', () => {
    expect(bannerMarkdown('reader', 'slotted')).toBe(
      '[![GitLab contributor banner](https://contributors.gitlab.com/users/reader/banner.svg?rebased=slotted)](https://contributors.gitlab.com/users/reader)',
    );
  });

  it('links every card the reader holds to their newest year here', () => {
    expect(cardsMarkdown('https://rebased.example', 'reader')).toBe(
      '[![Rebased cards](https://rebased.example/reader/cards.svg)](https://rebased.example/reader)',
    );
  });

  it('copies it, and says so where the clipboard refuses', async () => {
    const writeText = vi.fn(async () => {});

    expect(await copyMarkdown({ writeText }, 'the line')).toEqual({
      note: 'Copied the Markdown for your profile README.',
    });
    expect(writeText).toHaveBeenCalledWith('the line');
    expect(await copyMarkdown({}, 'the line')).toEqual({ note: 'Copying did not work here.' });
  });
});

describe('sharedLink', () => {
  it('carries the agreed campaign parameters in place of the query', () => {
    expect(sharedLink('https://rebased.example/reader/2026?code=secret#top', '2026', 'x')).toBe(
      'https://rebased.example/reader/2026?utm_source=x&utm_medium=social&utm_campaign=rebased-2026&utm_content=share-button',
    );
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
