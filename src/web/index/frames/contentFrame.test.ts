import { describe, expect, it } from 'vitest';
import { contentFrameCells } from './contentFrame';

const mdOnly = (classes: string) => classes.split(' ').filter((name) => name.startsWith('md:gl-col-'));
const belowMd = (classes: string) => classes.split(' ').filter((name) => !name.startsWith('md:'));

describe('the content frame layout', () => {
  it('puts the copy in columns 1–5 and the visualisation in 7–12, as the mockup does', () => {
    const { copy, visualisation } = contentFrameCells(false);
    expect(mdOnly(copy)).toEqual(['md:gl-col-start-1', 'md:gl-col-end-6']);
    expect(mdOnly(visualisation)).toEqual(['md:gl-col-start-7', 'md:gl-col-end-13']);
  });

  it('swaps the halves when flipped, copy in columns 8–12 and the visualisation in 1–6', () => {
    const { copy, visualisation } = contentFrameCells(true);
    expect(mdOnly(copy)).toEqual(['md:gl-col-start-8', 'md:gl-col-end-13']);
    expect(mdOnly(visualisation)).toEqual(['md:gl-col-start-1', 'md:gl-col-end-7']);
  });

  it('shares one row on wide screens, so a flipped copy sits beside the visualisation it precedes', () => {
    for (const flip of [false, true]) {
      const { copy, visualisation } = contentFrameCells(flip);
      expect(copy).toContain('md:gl-row-start-1');
      expect(visualisation).toContain('md:gl-row-start-1');
    }
  });

  it('ignores flip below md, where the copy stacks above the visualisation in reading order', () => {
    expect(belowMd(contentFrameCells(true).copy)).toEqual(belowMd(contentFrameCells(false).copy));
    expect(belowMd(contentFrameCells(true).visualisation)).toEqual(belowMd(contentFrameCells(false).visualisation));
  });

  it('keeps the blocks’ square light: at most 28vh tall below md, and min(100%, 44vh) from md', () => {
    const widths = contentFrameCells(false)
      .visualisation.split(' ')
      .filter((name) => /gl-w-/.test(name));
    expect(widths).toEqual(['gl-w-[min(100%,28vh)]', 'md:gl-w-[min(100%,44vh)]']);
  });
});
