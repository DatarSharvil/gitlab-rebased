export const VISUAL_COMPARE = 'tmp/visual-compare';
export const VISUAL_PORT = 6008;

export type Side = 'before' | 'after';

export const builtFor = (side: Side, part: 'storybook' | 'cards'): string => `${VISUAL_COMPARE}/${side}/${part}`;
