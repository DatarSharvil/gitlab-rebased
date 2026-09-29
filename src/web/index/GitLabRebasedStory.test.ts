import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';
import { storySlides } from './storySlides';

const STORY = 'src/web/index/GitLabRebasedStory.vue';

const source = readFileSync(STORY, 'utf8');
const template = parse(source, { filename: STORY }).descriptor.template?.content ?? '';

const addressed = (markup: string): string[] =>
  [...markup.matchAll(/slide\.id === '([^']+)'/g)].map(([, id]) => id).sort();

describe('the Rebased story', () => {
  it('addresses every declared slide and no other, so the list and the markup cannot drift', () => {
    expect(addressed(template)).toEqual(storySlides.map((slide) => slide.id).sort());
  });
});
