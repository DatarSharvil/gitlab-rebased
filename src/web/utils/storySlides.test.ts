import { describe, expect, it } from 'vitest';
import { storySlides } from './storySlides';

describe('the story slides', () => {
  it('gives each slide a distinct id, which keys its dot and addresses its content', () => {
    const ids = storySlides.map((slide) => slide.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  // Tailwind reads these three classes out of this file to emit the wash. A gradient spelt any
  // other way builds green and renders the slide with no background at all.
  it('gives each slide a three-stop gradient, because that is what Tailwind emits a wash for', () => {
    expect(storySlides.filter((slide) => !/^from-\S+ via-\S+ to-\S+$/.test(slide.gradient))).toEqual([]);
  });
});
