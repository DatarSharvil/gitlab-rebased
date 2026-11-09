import { describe, expect, it } from 'vitest';
import { marksOf } from '../../testing/stage';
import { ARCHETYPE_KEYS } from '../archetype';
import { EDGE_CASES, FIXTURES, linesWithheld } from '../figureFixtures';
import { INK } from '../palette';
import { ART, type ArtPixel, STAGE_HALF } from '../stage';
import { builderTypeStage } from './builderTypeStage';
import { questionStage } from './questionStage';

type Figures = Parameters<typeof builderTypeStage>[0];

const pixelsOf = (marks: ReturnType<typeof marksOf>): ArtPixel[] =>
  marks.flatMap((mark) => (mark.kind === 'pixels' && mark.alpha > 0 ? mark.pixels : []));

const revealed = (figures: Figures, arrive = 1, time = 0) =>
  pixelsOf(marksOf(builderTypeStage(figures), { arrive, time }));

const places = (pixels: ArtPixel[]) => new Set(pixels.map(({ x, y }) => `${x},${y}`));

const ink = (colour: ArtPixel['colour']) => colour.join(',');

describe('your builder type’s room', () => {
  it('names the archetype’s emblem for a screen reader', () => {
    expect(builderTypeStage(FIXTURES.guardian.figures).label).toBe('The Guardian’s emblem');
    expect(builderTypeStage(FIXTURES.engine.figures).label).toBe('The Engine’s emblem');
    expect(builderTypeStage(linesWithheld(FIXTURES.guardian).figures).label).toBe(
      'A builder’s emblem, the GitLab tanuki',
    );
  });

  it('shows the emblem the question built, in the same place', () => {
    for (const key of ARCHETYPE_KEYS) {
      const { figures } = FIXTURES[key];
      const built = pixelsOf(marksOf(questionStage(figures), { action: 1 }));
      const shown = places(revealed(figures, 0));
      for (const place of places(built)) expect(shown).toContain(place);
    }
  });

  it('shows a whole emblem, never a half-built one, as the room arrives', () => {
    for (const arrive of [0, 0.5, 1]) {
      expect(revealed(FIXTURES.mentor.figures, arrive).length).toBe(revealed(FIXTURES.mentor.figures, 1).length);
    }
  });

  it('sweeps colour across the emblem as the reveal arrives', () => {
    for (const key of ARCHETYPE_KEYS) {
      const before = revealed(FIXTURES[key].figures, 0);
      const after = revealed(FIXTURES[key].figures, 1);
      expect(new Set(before.map(({ colour }) => ink(colour)))).toEqual(new Set([ink(INK)]));
      expect(new Set(after.map(({ colour }) => ink(colour))).size).toBeGreaterThan(4);
    }
  });

  it('sets the pioneer’s and the artisan’s marks dark on a foil', () => {
    for (const key of ['pioneer', 'artisan'] as const) {
      const after = revealed(FIXTURES[key].figures);
      expect(places(after).size).toBeGreaterThan(places(revealed(FIXTURES.guardian.figures)).size);
      expect(after.some(({ colour }) => colour.every((channel) => channel < 20))).toBe(true);
    }
    expect(revealed(FIXTURES.guardian.figures).some(({ colour }) => colour.every((channel) => channel < 20))).toBe(
      false,
    );
  });

  it('shows the tanuki the question built when the archetype is withheld, in the emblem’s ink, unswept', () => {
    const withheld = linesWithheld(FIXTURES.guardian).figures;
    const shown = revealed(withheld);
    expect(shown.length).toBeGreaterThan(1000);
    expect(new Set(shown.map(({ colour }) => ink(colour)))).toEqual(new Set([ink(INK)]));
    expect(places(shown)).toEqual(places(pixelsOf(marksOf(questionStage(withheld), { action: 1 }))));
    expect(revealed(EDGE_CASES.nothingMerged).length).toBeGreaterThan(1000);
  });

  it('stands on a blank stage, within the room', () => {
    for (const key of ARCHETYPE_KEYS) {
      const stage = builderTypeStage(FIXTURES[key].figures);
      expect(stage.road).toBeUndefined();
      expect(stage.ground).toBeUndefined();
      const xs = revealed(FIXTURES[key].figures).map(({ x }) => x * ART);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(-STAGE_HALF);
      expect(Math.max(...xs)).toBeLessThanOrEqual(STAGE_HALF);
    }
  });

  it('is still at time 0 and drifts its colour after', () => {
    const { figures } = FIXTURES.refactorer;
    expect(revealed(figures, 1, 0)).toEqual(revealed(figures, 1, 0));
    expect(revealed(figures, 1, 2)).not.toEqual(revealed(figures, 1, 0));
  });
});
