import { describe, expect, it } from 'vitest';
import { drawnRun } from '../../../testing/drawnRun';
import { EDGE_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld } from '../../figureFixtures';
import { spoken } from '../../phrases';
import type { StoryFigures } from '../../storyFigures';
import { type StoryLevel, storyLevels } from '../../storyLevels';
import { emblemRelic } from '../end/emblemArt';
import { createPlay, type Play } from '../engine';
import { captionOf } from '../levelText';
import { atMoment, driven, playLevel } from '../playLevel';
import { barsFor, RELIC, ratioLine, relicOf, tallyRows, yourClass } from './yourClass';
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
        const line = spoken(captionOf(story, now.level.done, now.level.counted).counter);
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
    ['guardian', 'Guardian'],
    ['mentor', 'Mentor'],
    ['engine', 'Engine'],
    ['pioneer', 'Pioneer'],
    ['refactorer', 'Refactorer'],
    ['artisan', 'Artisan'],
  ] as const)('prints the %s relic in its own emblem’s shape and reveals the class by name', (fixture, name) => {
    const level = levelOf(FIXTURES[fixture].figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({ relic: relicOf(level.archetype), said: said(play) }).toEqual({
      relic: emblemRelic(fixture),
      said: expect.arrayContaining([expect.stringMatching(`^Your class: ${name}\\. `), `${name} · your class`]),
    });
  });

  it('prints the kit’s own relic and reveals no class, never a stand-in, when the line counts were withheld', () => {
    const level = levelOf(linesWithheld(FIXTURES.guardian).figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({
      archetype: level.archetype,
      relic: relicOf(level.archetype),
      said: said(play).slice(0, 2),
      beamedOut: play.beamedOut,
    }).toEqual({
      archetype: null,
      relic: RELIC,
      said: [
        'Every change, review and comment shaped your year. The way out is ahead.',
        expect.not.stringMatching(/your class/),
      ],
      beamedOut: true,
    });
    expect(said(play).join('|')).not.toMatch(/Builder|your class/);
  });

  it('holds the class name across the frame while the reading lands, then hands it to the caption', () => {
    const level = levelOf(FIXTURES.mentor.figures);
    const play = createPlay(level);
    driven(play, yourClassRoute(), 30, (now) => now.level.done);

    expect(level.reveal).toBe('Mentor');
    driven(play, () => ({}), 3);
    expect(level.reveal).toBeUndefined();
  });

  it('waits 0.42 seconds after the class name fades before the caption comes back and the toast fires', () => {
    const level = levelOf(FIXTURES.mentor.figures);
    const play = createPlay(level);
    driven(play, yourClassRoute(), 30, (now) => now.level.done);
    driven(
      play,
      () => ({}),
      3,
      (now) => now.level.reveal === undefined,
    );
    play.events.splice(0);
    const faded = { held: level.captionHeld, said: said(play) };
    driven(play, () => ({}), 0.38);
    const pausing = { held: level.captionHeld, said: said(play) };
    driven(play, () => ({}), 0.08);

    expect([faded, pausing, { held: level.captionHeld, said: said(play) }]).toEqual([
      { held: true, said: [] },
      { held: true, said: [] },
      { held: false, said: ['Mentor · your class'] },
    ]);
  });

  it('holds the caption from the moment the class name shows', () => {
    const level = levelOf(FIXTURES.mentor.figures);
    const play = createPlay(level);
    const before = level.captionHeld;
    driven(play, yourClassRoute(), 30, (now) => now.level.done);

    expect({ before, held: level.captionHeld }).toEqual({ before: false, held: true });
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
    const { play } = drawnRun(levelOf(FIXTURES.maximum.figures), yourClassRoute(), 40);

    expect(play.beamedOut).toBe(true);
  });
});

describe('the reading under the relic', () => {
  it('words each tally so the bars say what they count', () => {
    expect(tallyRows(103, 1).map(({ label }) => label)).toEqual(['103 REVIEWS', '1 CHANGE']);
  });

  it.each([
    [1, 4, 1],
    [12, 40, 1],
    [0, 4, 0],
    [103, 4, 26],
  ])('gives a tally of %i at %i a block %i blocks', (count, per, blocks) => {
    expect(barsFor(count, per)).toBe(blocks);
  });

  it.each([
    [103, 34, '3 REVIEWS FOR EVERY CHANGE'],
    [12, 40, '3.3 CHANGES FOR EVERY REVIEW'],
    [5, 5, '1 REVIEW FOR EVERY CHANGE'],
    [0, 34, ''],
  ])('says %i reviews to %i changes as "%s"', (reviews, changes, line) => {
    expect(ratioLine(reviews, changes)).toBe(line);
  });
});
