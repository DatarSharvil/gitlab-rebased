import { describe, expect, it } from 'vitest';
import { storyOf } from '../../../testing/storyOf';
import { COLLABORATION_CASES, FIXTURE_YEAR, FIXTURES, linesWithheld } from '../../figureFixtures';
import { spoken } from '../../phrases';
import type { StoryFigures } from '../../storyFigures';
import { emblemRelic } from '../end/emblemArt';
import { createPlay, type Play } from '../engine';
import { captionOf } from '../levelText';
import { driven, playLevel } from '../playLevel';
import { barsFor, ratioLine, relicOf, tallyRows, yourClass } from './yourClass';
import { yourClassRoute } from './yourClassRoute';

const levelOf = (figures: StoryFigures) => yourClass(storyOf('your-class', figures));

const said = (play: Play) =>
  play.events.flatMap((event) => (event.kind === 'toast' || event.kind === 'announce' ? [event.text] : []));

describe('Your class', () => {
  it('prints the relic, reveals the class, opens the gate and beams out on a scripted run', () => {
    const level = levelOf(FIXTURES.guardian.figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({
      printed: level.asm,
      done: play.level.done,
      open: level.gate.open > 0.6,
      collectible: play.level.geometry.collectible,
      beamedOut: play.beamedOut,
    }).toEqual({ printed: 1, done: true, open: true, collectible: null, beamedOut: true });
  });

  it('counts the card assembling up in the caption as it prints, then the tally', () => {
    const story = storyOf('your-class', FIXTURES.guardian.figures);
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

    expect(lines[0]).toBe('your card · 0%');
    expect(lines).toContain('your card · 50%');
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

  it('prints the relic of the class read without lines, and reveals it, when the line counts were withheld', () => {
    const level = levelOf(linesWithheld(FIXTURES.guardian).figures);
    const play = playLevel(level, yourClassRoute(), 40);

    expect({ relic: relicOf(level.archetype), said: said(play) }).toEqual({
      relic: emblemRelic('guardian'),
      said: expect.arrayContaining(['Guardian · your class']),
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

    expect({ printed: level.asm < 1, padOff: play.level.geometry.padOff, beamedOut: play.beamedOut }).toEqual({
      printed: true,
      padOff: true,
      beamedOut: false,
    });
  });
});

describe('the reading under the relic', () => {
  it('words each tally so the bars say what they count', () => {
    expect(tallyRows(103, 1).map(({ label }) => label)).toEqual(['103 REVIEWS', '1 CHANGE']);
  });

  it.each([
    [103, 0, ['103 REVIEWS']],
    [0, 12, ['12 CHANGES']],
    [0, 0, []],
  ])('draws no tally of zero, of %i reviews and %i changes', (reviews, changes, labels) => {
    expect(tallyRows(reviews, changes).map(({ label }) => label)).toEqual(labels);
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

  it('words the floor of a collaboration reading by the two figures its signal was read from', () => {
    const { approver } = COLLABORATION_CASES;
    const story = storyOf('your-class', approver.figures, { reader: approver.subject, gitlabYear: FIXTURE_YEAR });
    if (story.id !== 'your-class' || !story.tallies) throw new Error('no Your class tally');
    const [over, under] = story.tallies;
    const nouns = [over.noun, under.noun] as const;

    expect(tallyRows(over.count, under.count, nouns).map(({ label }) => label)).toEqual([
      '80 APPROVALS',
      '26 ISSUES AND MRS OPENED',
    ]);
    expect(ratioLine(over.count, under.count, nouns)).toBe('3.1 APPROVALS FOR EVERY ISSUE OR MR OPENED');
  });
});
