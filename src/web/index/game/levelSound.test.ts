import { describe, it } from 'vitest';
import { expectPlayable, expectSeamlessLoop } from '../../testing/sounds';
import { SPLASH } from './levelSound';
import type { RunnerSound } from './runnerSound';

const modules = import.meta.glob<Record<string, unknown>>(['./*Sound.ts', './end/*Sound.ts'], { eager: true });

const sounds: [string, RunnerSound][] = [
  ['SPLASH', SPLASH],
  ...Object.values(modules).flatMap((exports) =>
    Object.entries(exports)
      .filter(([name]) => name.endsWith('_SOUNDS'))
      .flatMap(([name, set]) =>
        Object.entries(set as Record<string, RunnerSound>).map(([key, sound]): [string, RunnerSound] => [
          `${name}.${key}`,
          sound,
        ]),
      ),
  ),
];

describe('every sound of the game', () => {
  it.each(sounds.filter(([, sound]) => !sound.loop))('%s is audible, never clips and ends in silence', (_, sound) =>
    expectPlayable(sound),
  );

  it.each(sounds.filter(([, sound]) => sound.loop))(
    '%s is audible, never clips and its last sample meets its first',
    (_, sound) => expectSeamlessLoop(sound),
  );
});
