import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { storySlides } from './storySlides';

// A template that drifts from the deck fails silently: `animateSlide` returns on a missed selector.
const STORY = 'src/web/index/GitLabRebasedStory.vue';

const source = readFileSync(STORY, 'utf8');
const template = parse(source, { filename: STORY }).descriptor.template?.content ?? '';

// Sorted: a block is addressed by id, so where it sits among the others decides nothing.
const addressed = (markup: string): string[] =>
  [...markup.matchAll(/slide\.id === '([^']+)'/g)].map(([, id]) => id).sort();

describe('the Rebased story', () => {
  it('numbers its slides off the list, so no block carries an index of its own', () => {
    expect(template).toMatch(/:data-slide-index="index"/);
    expect(template).not.toMatch(/data-slide-index="\d/);
  });

  it('addresses every declared slide and no other, so the list and the markup cannot drift', () => {
    expect(addressed(template)).toEqual(storySlides.map((slide) => slide.id).sort());
  });

  it('takes every wash from the list, so a gradient is written once', () => {
    expect(storySlides.filter((slide) => source.includes(slide.gradient))).toEqual([]);
  });
});
