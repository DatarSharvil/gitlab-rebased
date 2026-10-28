import { describe, expect, it } from 'vitest';
import { marksOf } from '../../testing/stage';
import { ART, type ArtPixel } from '../stage';
import { SCENE } from './builderScene';
import { builderTypeStage, WINDOW } from './builderTypeStage';
import { EDGE_CASES, FIXTURES, linesWithheld } from './figureFixtures';

const pixelsOf = (figures: Parameters<typeof builderTypeStage>[0], time = 0): ArtPixel[] =>
  marksOf(builderTypeStage(figures), { time }).flatMap((mark) => (mark.kind === 'pixels' ? mark.pixels : []));

describe('your builder type’s room', () => {
  it('names the archetype’s scene for a screen reader', () => {
    expect(builderTypeStage(FIXTURES.guardian.figures).label).toBe("The Guardian's scene, framed, with you beside it");
    expect(builderTypeStage(linesWithheld(FIXTURES.guardian).figures).label).toBe('A framed scene with you beside it');
  });

  it('frames a different scene for each archetype', () => {
    const scenes = (['guardian', 'mentor', 'engine', 'pioneer', 'refactorer', 'artisan'] as const).map((key) =>
      JSON.stringify(pixelsOf(FIXTURES[key].figures)),
    );
    expect(new Set(scenes).size).toBe(6);
  });

  it('still frames a scene with the lines withheld, and in a year with nothing merged', () => {
    expect(pixelsOf(linesWithheld(FIXTURES.guardian).figures).length).toBeGreaterThan(1000);
    expect(pixelsOf(EDGE_CASES.nothingMerged).length).toBeGreaterThan(1000);
  });

  it('stands the frame on the road, clear of the lead block, within the room', () => {
    for (const fixture of Object.values(FIXTURES)) {
      const pixels = pixelsOf(fixture.figures);
      const xs = pixels.map(({ x }) => x * ART);
      const ys = pixels.map(({ y }) => 5 + y * ART);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(-12);
      expect(Math.max(...xs)).toBeLessThanOrEqual(12);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(-14);
      expect(Math.max(...ys)).toBeLessThan(4);
    }
  });

  it('shows the stony ground deep under the scene and the castle’s battlements whole', () => {
    expect(WINDOW.bottom - SCENE.ground).toBeGreaterThanOrEqual(7);
    expect(WINDOW.top).toBeLessThan(SCENE.ground - 53);
  });

  it('is still at time 0 and twinkles its stars after', () => {
    const figures = FIXTURES.mentor.figures;
    expect(pixelsOf(figures, 0)).toEqual(pixelsOf(figures, 0));
    expect(pixelsOf(figures, 0).every(({ alpha }) => alpha === undefined || alpha === 1)).toBe(true);
    expect(pixelsOf(figures, 2).some(({ alpha }) => alpha !== undefined && alpha < 1)).toBe(true);
  });

  it('fades in as the room lights', () => {
    const [still] = marksOf(builderTypeStage(FIXTURES.guardian.figures), { arrive: 0 });
    expect(still.alpha).toBe(0);
  });
});
