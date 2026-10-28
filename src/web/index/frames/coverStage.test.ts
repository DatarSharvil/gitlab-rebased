import { describe, expect, it } from 'vitest';
import { stageGeometry } from '../stage';
import { besideEyebrow, coverEyebrow, coverStage } from './coverStage';

describe('the cover’s stage', () => {
  it('is bare: no road, no room and nothing for a screen reader, the title saying it all', () => {
    const stage = coverStage();
    expect(stage.road).toBeUndefined();
    expect(stage.marks).toBeUndefined();
    expect(stage.label).toBe('');
    expect(stage.scene).toBe('cover');
  });

  it('still says where the sign-in page’s eyebrow sits, against the right gutter of a wide screen', () => {
    const geometry = stageGeometry(1440, 900);
    const at = besideEyebrow(geometry);
    expect(geometry.right + at.x * geometry.unit + (geometry.cell * 1.2) / 2).toBeCloseTo(1440 - 72);
    expect(geometry.middle + at.y * geometry.unit).toBeCloseTo(coverEyebrow(geometry).middle);
  });
});
