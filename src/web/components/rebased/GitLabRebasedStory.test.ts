import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { storySlides } from '../../utils/storySlides';

// `src/web/utils/storySlides.ts` is the story's deck: its order, its count and so its indices. These
// rules close the routes back out of it that the template took before — a block per slide, each
// numbering itself and repeating its wash — because a template that drifts from the list animates
// nothing and says nothing about it (`animateSlide` returns on a missed selector).
const STORY = 'src/web/components/rebased/GitLabRebasedStory.vue';

const source = readFileSync(STORY, 'utf8');
const template = parse(source, { filename: STORY }).descriptor.template?.content ?? '';

// The one spelling that selects a slide's content. Sorted, because a block is addressed by id:
// where it sits among the others decides nothing, and a rule over that would be the hand
// alignment these replace.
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

  // The rule above is only as good as the spelling it looks for, and a template rewritten past it
  // reads as a story with no slides at all rather than as a failure.
  it('would notice a block the list does not declare', () => {
    expect(addressed(`<div v-else-if="slide.id === 'b-side'" class="text-center" />`)).toEqual(['b-side']);
  });

  it('takes every wash from the list, so a gradient is written once', () => {
    expect(storySlides.filter((slide) => source.includes(slide.gradient))).toEqual([]);
  });
});
