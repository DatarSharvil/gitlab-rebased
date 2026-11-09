import { describe, expect, it } from 'vitest';
import { recordingCanvas } from '../../../testing/recordingCanvas';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld } from '../../figureFixtures';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { drawPlay, surfaceFor } from '../draw';
import { createPlay, type Play } from '../engine';
import { captionOf } from '../levelText';
import { atMoment, driven, playLevel } from '../playLevel';
import { relicInks, yourClass } from './yourClass';
import { yourClassRoute } from './yourClassRoute';

const CONTEXT = { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR };

const SHOWN = {
  minimum: FIXTURES.minimum.figures,
  sparse: FIXTURES.sparse.figures,
  maximum: FIXTURES.maximum.figures,
  guardian: FIXTURES.guardian.figures,
  mentor: FIXTURES.mentor.figures,
  engine: FIXTURES.engine.figures,
  pioneer: FIXTURES.pioneer.figures,
  refactorer: FIXTURES.refactorer.figures,
  artisan: FIXTURES.artisan.figures,
  nothingMerged: EDGE_CASES.nothingMerged,
  withheld: linesWithheld(FIXTURES.guardian).figures,
};

const storyOf = (figures: StoryFigures): StoryLevel => {
  const story = storyLevels(figures, CONTEXT).find(({ id }) => id === 'your-class');
  if (!story) throw new Error('no Your class');
  return story;
};

const levelOf = (figures: StoryFigures) => yourClass(storyOf(figures));

const said = (play: Play) =>
  play.events.flatMap((event) => (event.kind === 'toast' || event.kind === 'announce' ? [event.text] : []));

describe('Your class', () => {
  it('prints the relic, reveals the class, opens the gate and beams out on a scripted run', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({
      printed: level.asm,
      done: level.done,
      open: level.gate.open > 0.6,
      collectible: level.geometry.collectible,
      beamedOut: play.beamedOut,
    }).toEqual({ printed: 1, done: true, open: true, collectible: null, beamedOut: true });
  });

  it('counts the relic assembling up in the caption as it prints, then the tally', () => {
    const story = storyOf(FIXTURES.guardian.figures);
    const level = yourClass(story);
    const lines: string[] = [];
    playLevel(
      level,
      (now) => {
        const line = captionOf(story, now.level.done, now.level.counted).counter;
        if (lines.at(-1) !== line) lines.push(line);
        return yourClassRoute()(now);
      },
      40,
    );

    expect(lines[0]).toBe('relic assembling · 0%');
    expect(lines).toContain('relic assembling · 50%');
    expect(lines.at(-1)).toMatch(/reviews · .* changes · .* to 1$/);
  });

  it.each([
    ['guardian', 'Guardian', '#9fb6d6'],
    ['mentor', 'Mentor', '#ffb347'],
    ['engine', 'Engine', '#ff6a3a'],
    ['pioneer', 'Pioneer', '#ff5fa2'],
    ['refactorer', 'Refactorer', '#d8f55a'],
    ['artisan', 'Artisan', '#c79bff'],
  ] as const)('prints the %s relic in its emblem colour and reveals the class by name', (fixture, name, ink) => {
    const level = levelOf(FIXTURES[fixture].figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({ ink: relicInks(level.archetype).X, said: said(play) }).toEqual({
      ink,
      said: expect.arrayContaining([expect.stringMatching(`^Your class: ${name}\\. `), `${name} · your class`]),
    });
  });

  it('prints the kit’s own relic and reveals a builder, no archetype, when the line counts were withheld', () => {
    const level = levelOf(linesWithheld(FIXTURES.guardian).figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({
      archetype: level.archetype,
      ink: relicInks(level.archetype),
      said: said(play).slice(0, 2),
      beamedOut: play.beamedOut,
    }).toEqual({
      archetype: null,
      ink: { X: '#a997e1', H: '#e1daf7' },
      said: [
        'Your class: Builder. Every change, review and comment shaped your year. The way out is ahead.',
        'Builder · your class',
      ],
      beamedOut: true,
    });
  });

  it('holds the class name across the frame while the reading lands, then hands it to the caption', () => {
    const level = levelOf(FIXTURES.mentor.figures);
    const play = createPlay(level);
    driven(play, yourClassRoute(), 30, (now) => now.level.done);

    expect(level.reveal).toBe('Mentor');
    driven(play, () => ({}), 3);
    expect(level.reveal).toBeUndefined();
  });

  it('keeps the pad dark until the reading is done and the gate has opened', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, () => ({ right: true }), 20);

    expect({ printed: level.asm < 1, padOff: level.geometry.padOff, beamedOut: play.beamedOut }).toEqual({
      printed: true,
      padOff: true,
      beamedOut: false,
    });
  });

  it.each(Object.entries(SHOWN))('opens the %s payoff on the reveal, the runner on the floor', (_, figures) => {
    const play = atMoment(levelOf(figures), 'payoff', yourClassRoute(), { still: true });

    expect({ done: play.level.done, hidden: play.runner.hidden }).toEqual({ done: true, hidden: false });
  });

  it('lays the line out from the 480 pixel reference width, whatever the width of the screen', () => {
    const placed = (W: number) =>
      createPlay(levelOf(FIXTURES.guardian.figures), { view: { W, H: 300 } }).level.geometry;

    expect(placed(900)).toEqual(placed(480));
    expect(placed(480).LW).toBe(1008);
  });

  it('draws every moment of a heavy year, from the dark line to the beam out', () => {
    const canvasOf = (width: number, height: number) => recordingCanvas(width, height).canvas;
    const surface = surfaceFor(canvasOf(480, 300), canvasOf, 480, 300);
    const route = yourClassRoute();
    const play = driven(
      createPlay(levelOf(FIXTURES.maximum.figures)),
      (now) => {
        drawPlay(surface, now);
        return route(now);
      },
      40,
    );

    expect(play.beamedOut).toBe(true);
  });
});
