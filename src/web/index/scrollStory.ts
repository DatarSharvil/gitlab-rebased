import type { Component } from 'vue';
import type { FrameBlocks } from './blockLayer';

export interface StoryFrame<C = Component> {
  id: string;
  label: string;
  component: C;
  props: Record<string, unknown>;
  length?: number;
  blocks?: FrameBlocks;
}

export const SECTION_LENGTH = 1;

export const RAIL_LANDING = 0.6;

export const SCRUB = 0.5;

export const frameFlip = (index: number): boolean => index % 2 === 0;

export const currentFrame = (scroll: number, viewport: number, starts: readonly number[]): number =>
  Math.max(
    0,
    starts.findLastIndex((start) => start <= scroll + viewport / 2),
  );

export const railBehavior = (reduced: boolean): ScrollBehavior => (reduced ? 'auto' : 'smooth');

const svh = (screens: number) => `${Math.round(screens * 100)}svh`;

export const frameSection = (index: number, length = SECTION_LENGTH) => ({
  height: svh(1 + length),
  landing: svh(index === 0 ? 0 : length * RAIL_LANDING),
});

export const takesFlip = (component: object): boolean => {
  const props = 'props' in component ? component.props : undefined;
  return Array.isArray(props) ? props.includes('flip') : typeof props === 'object' && props !== null && 'flip' in props;
};
