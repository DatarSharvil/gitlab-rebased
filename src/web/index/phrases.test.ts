import { describe, expect, it } from 'vitest';
import { counted, inWords, linked, linkRuns, ordinalInWords, plural, shownCopy, spoken } from './phrases';

describe('what a frame copy shows', () => {
  it('drops a clause whose figure was withheld, keeping the rest of the body', () => {
    const copy = shownCopy({
      headline: ['You made camp.'],
      body: [
        [{ figure: 212, key: true }, ' merges.'],
        ['The first was ', { figure: undefined }, '.'],
        ['You kept going.'],
      ],
    });
    expect(copy.body).toEqual([[{ text: '212', key: true, dim: false }, ' merges.'], ['You kept going.']]);
  });

  it('marks the headline figure that carries the frame, and a dimmed lead-in', () => {
    const copy = shownCopy({
      headline: [{ figure: 'GitLab began.', dim: true }, ' You made ', { figure: 495, key: true }, ' contributions.'],
      body: [],
    });
    expect(copy.headline).toEqual([
      { text: 'GitLab began.', key: false, dim: true },
      ' You made ',
      { text: '495', key: true, dim: false },
      ' contributions.',
    ]);
    expect(spoken(copy.headline)).toBe('GitLab began. You made 495 contributions.');
  });

  it('groups a figure in the body as the rest of the site does, and keeps a zero that was counted', () => {
    const copy = shownCopy({ headline: ['You went wide.'], body: [[{ figure: 0 }, ' reviews, ', { figure: 2289 }]] });
    expect(copy.body).toEqual([
      [{ text: '0', key: false, dim: false }, ' reviews, ', { text: '2,289', key: false, dim: false }],
    ]);
  });
});

describe('a linked phrase', () => {
  const PLATFORM = 'https://contributors.gitlab.com';

  it('links the words and figures it wraps as one link, spoken as the words alone', () => {
    const { headline } = shownCopy({
      headline: ['You are a ', ...linked(PLATFORM, 'Level ', { figure: 3, key: true }, ' contributor'), '.'],
      body: [],
    });
    expect(linkRuns(headline)).toEqual([
      { phrases: ['You are a '] },
      {
        href: PLATFORM,
        phrases: [
          { text: 'Level ', key: false, dim: false },
          { text: '3', key: true, dim: false },
          { text: ' contributor', key: false, dim: false },
        ],
      },
      { phrases: ['.'] },
    ]);
    expect(spoken(headline)).toBe('You are a Level 3 contributor.');
  });

  it('leaves the words plain where there is no page to link to', () => {
    expect(linked(undefined, 'A private project', { figure: 3 })).toEqual(['A private project', { figure: 3 }]);
  });

  it('links to nothing but a web page', () => {
    const { headline } = shownCopy({ headline: linked('javascript:alert(1)', 'gitlab'), body: [] });
    expect(linkRuns(headline)).toEqual([{ phrases: [{ text: 'gitlab', key: false, dim: false }] }]);
  });

  it('keeps a withheld figure withheld inside a link, dropping its clause', () => {
    const { body } = shownCopy({ headline: [], body: [linked(PLATFORM, { figure: undefined }), ['Kept.']] });
    expect(body).toEqual([['Kept.']]);
  });
});

describe('the frame copy', () => {
  it('names one of a thing in the singular and any other count in the plural', () => {
    expect([0, 1, 2].map((count) => plural(count, 'issue'))).toEqual(['issues', 'issue', 'issues']);
  });

  it('reads a negative count by its size, as a net figure of −1 line is one line', () => {
    expect(plural(-1, 'line')).toBe('line');
  });

  it('counts a figure grouped as the frame figure is, its noun in the singular at one either way', () => {
    expect(counted(1, 'issue')).toBe('1 issue');
    expect(counted(0, 'issue')).toBe('0 issues');
    expect(counted(1_000_000, 'issue')).toBe('1,000,000 issues');
    expect(counted(-1, 'line')).toBe('-1 line');
    expect(counted(-871, 'line')).toBe('-871 lines');
  });
});

describe('a count in words', () => {
  it.each([
    [0, 'zero'],
    [1, 'one'],
    [19, 'nineteen'],
    [20, 'twenty'],
    [64, 'sixty-four'],
    [99, 'ninety-nine'],
    [100, '100'],
    [312, '312'],
    [1_204, '1,204'],
  ])('%i reads as %s: words below a hundred, digits from there', (count, words) => {
    expect(inWords(count)).toBe(words);
  });
});

describe('a place in words', () => {
  it.each([
    [1, 'first'],
    [2, 'second'],
    [3, 'third'],
    [9, 'ninth'],
    [12, 'twelfth'],
    [16, 'sixteenth'],
    [20, 'twentieth'],
    [21, 'twenty-first'],
    [101, '101st'],
    [111, '111th'],
  ])('%i reads as %s', (count, words) => {
    expect(ordinalInWords(count)).toBe(words);
  });
});
