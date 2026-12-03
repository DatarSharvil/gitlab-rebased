import { describe, expect, it } from 'vitest';
import { shareCardAssets } from '~/web/components/rebased/renderShareCard';
import { CARDS_EMBED, type Embed, YEAR_EMBEDS } from '~/web/components/sitePages';
import { type ShareCardFigures, shareCardOf } from '~/web/figures/shareCard';
import { COLLABORATION_CASES, FIXTURE_YEAR, FIXTURES, type StoryFixture } from '~/web/index/figureFixtures';
import { BADGE_SIDE, embedSvg, MINI_WIDTH, noCardSvg, SHOWCASE_WIDTH, STRIP } from './embeds';

const assets = await shareCardAssets();

const cardOf = ({ subject, figures }: StoryFixture, year = FIXTURE_YEAR): ShareCardFigures => {
  const figured = shareCardOf(figures, subject, FIXTURE_YEAR);

  return { ...figured, year, card: { ...figured.card, year } };
};

const GUARDIAN = cardOf(FIXTURES.guardian);
const YEARS = [GUARDIAN, cardOf(FIXTURES.engine, '2025'), cardOf(FIXTURES.mentor, '2024')];
const LONGEST = cardOf(FIXTURES.maximum);

const EVERY: readonly Embed[] = [...YEAR_EMBEDS, CARDS_EMBED];

const sizeOf = (svg: string) => /^<svg [^>]*width="(\d+)" height="(\d+)"/.exec(svg)?.slice(1).map(Number);

const sweeps = (svg: string) =>
  [...svg.matchAll(/animation:\S+ ([\d.]+)s ease-out ([\d.]+)s (\d+) both/g)].map(
    ([, every, delay, times]) => Number(delay) + Number(every) * Number(times),
  );

describe('an embed of a subject’s card', () => {
  it.each([
    ['strip.svg', [STRIP.width, STRIP.height]],
    ['mini.svg', [MINI_WIDTH, 177]],
    ['card.svg', [SHOWCASE_WIDTH, 276]],
    ['badge.svg', [BADGE_SIDE, BADGE_SIDE]],
  ] as const)('draws %s at %j', (embed, size) => {
    expect(sizeOf(embedSvg(embed, YEARS, assets))).toEqual(size);
  });

  it.each(EVERY)('draws %s asking for nothing outside itself, as an <img> may not', (embed) => {
    const svg = embedSvg(embed, YEARS, assets);

    expect(svg).not.toMatch(/(?:href|src)="(?!#)/);
    expect(svg).not.toMatch(/url\((?!#)/);
    expect(svg).not.toMatch(/<text\b|@font-face|<script|<foreignObject/);
  });

  it.each(YEAR_EMBEDS)('keeps %s under 100 KB, so a banner fetching it stays quick', (embed) => {
    expect(embedSvg(embed, [LONGEST], assets).length).toBeLessThan(100 * 1024);
  });

  it.each(EVERY)('stops %s moving within five seconds, and moves it not at all where asked not to', (embed) => {
    const svg = embedSvg(embed, YEARS, assets);

    expect(sweeps(svg).length).toBeGreaterThan(0);
    expect(Math.max(...sweeps(svg))).toBeLessThanOrEqual(5);
    expect(svg).toContain('@media (prefers-reduced-motion:reduce)');
  });

  it('draws the strip in the banner’s light palette, and its dark one where the reader is in dark', () => {
    const svg = embedSvg('strip.svg', YEARS, assets);

    expect(svg).toMatch(/\.k-bg\{fill:#FFFFFF\}.*@media \(prefers-color-scheme:dark\)\{\.k-bg\{fill:#18171c\}/);
    expect(svg).not.toMatch(/#00000\d|#00001\d/);
  });

  it('names the year’s card for a reader who cannot see it', () => {
    expect(embedSvg('badge.svg', YEARS, assets)).toMatch(/<title>Rebased 2026: @priya\.raman, the Guardian,/);
  });

  it('draws the newest card of all but the sheet, and every card on the sheet', () => {
    const sheet = embedSvg(CARDS_EMBED, YEARS, assets);

    expect(embedSvg('mini.svg', YEARS, assets)).toBe(embedSvg('mini.svg', [GUARDIAN], assets));
    expect(sheet).toMatch(/2026, the Guardian; 2025, the Engine; 2024, the Mentor/);
    expect(sizeOf(sheet)).toEqual([STRIP.width, STRIP.height + 20 + 276]);
  });

  it('draws a year with nothing merged by what the reader did do', () => {
    const { subject, figures } = COLLABORATION_CASES.designer;

    expect(embedSvg('strip.svg', [shareCardOf(figures, subject, FIXTURE_YEAR)], assets)).toMatch(/comments/i);
  });

  it('draws two archetypes as two cards', () => {
    expect(embedSvg('badge.svg', [cardOf(FIXTURES.mentor)], assets)).not.toBe(
      embedSvg('badge.svg', [cardOf(FIXTURES.engine)], assets),
    );
  });
});

describe('what an address with no card answers', () => {
  it('is the same for anybody, at the strip’s size', () => {
    const svg = noCardSvg(assets, 'rebased.example.com');

    expect(sizeOf(svg)).toEqual([STRIP.width, STRIP.height]);
    expect(svg).toContain('<title>Get your Rebased card at rebased.example.com</title>');
  });
});
