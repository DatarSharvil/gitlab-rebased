import { describe, expect, it } from 'vitest';
import { shownCopy } from './frameCopy';
import { reachFrameCopy } from './reachFrame';

const projects = (...merged: number[]) => merged.map((count, index) => ({ name: `p${index}`, merged: count }));

describe('the Reach frame copy', () => {
  it('counts the projects, spells the count out, and names the top project with its merge requests', () => {
    expect(shownCopy(reachFrameCopy(projects(38, 31, 27, 24, 20, 16, 14, 12, 10, 8, 6, 3, 2, 1)))).toEqual({
      headline: 'You went wide.',
      body: [
        [
          { text: '14', key: true },
          ' projects. Fourteen small worlds, each a little brighter for your having been there.',
        ],
      ],
      caption: [
        ['projects', '14'],
        ['top_project', 'p0, 38 MRs'],
      ],
    });
  });

  it('speaks of one world, in the singular, when all the work went into one project', () => {
    expect(shownCopy(reachFrameCopy([{ name: 'handbook', merged: 1 }]))).toEqual({
      headline: 'You went deep.',
      body: [[{ text: '1', key: true }, ' project. One small world, a little brighter for your having been there.']],
      caption: [
        ['projects', '1'],
        ['top_project', 'handbook, 1 MR'],
      ],
    });
  });

  it('counts a private top project but never names it', () => {
    const copy = shownCopy(reachFrameCopy([{ name: null, merged: 12 }, ...projects(4)]));
    expect(copy.caption).toEqual([['projects', '2']]);
    expect(JSON.stringify(copy)).not.toContain('null');
  });

  it('spells out counts below a hundred and writes larger ones in digits', () => {
    expect(shownCopy(reachFrameCopy(projects(...Array.from({ length: 21 }, () => 1)))).body[0]?.[1]).toContain(
      'Twenty-one small worlds',
    );
    expect(shownCopy(reachFrameCopy(projects(...Array.from({ length: 60 }, () => 1)))).body[0]?.[1]).toContain(
      'Sixty small worlds',
    );
    expect(shownCopy(reachFrameCopy(projects(...Array.from({ length: 312 }, () => 1)))).body[0]?.[1]).toContain(
      '312 small worlds',
    );
  });

  it('leaves out the count and the top project when nothing merged this year', () => {
    expect(shownCopy(reachFrameCopy([]))).toEqual({
      headline: 'Your projects are still ahead.',
      body: [],
      caption: [],
    });
  });
});
