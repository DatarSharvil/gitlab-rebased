import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { renderShareCard, shareCardAssets } from '../src/web/components/rebased/renderShareCard';
import { shareCardOf } from '../src/web/figures/shareCard';
import {
  EDGE_CASES,
  FIXTURE_YEAR,
  FIXTURES,
  linesWithheld,
  type StoryFixture,
} from '../src/web/index/frames/figureFixtures';
import { roadCardDrawing } from '../src/web/index/frames/roadCardDrawing';
import { cardFaces, roadCardSvg } from '../src/web/index/frames/roadCardSvg';

const into = process.argv[2];

if (into === undefined) {
  console.error('Name the directory to write the cards into: tsx scripts/visual_cards.ts <directory>');
  process.exit(2);
}

const CARDS: Record<string, StoryFixture> = {
  ...FIXTURES,
  nothingMerged: { ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged },
  archetypeWithheld: linesWithheld(FIXTURES.maximum),
};

await mkdir(into, { recursive: true });
const faces = cardFaces(await shareCardAssets());
for (const [name, { subject, figures }] of Object.entries(CARDS)) {
  const shared = shareCardOf(figures, subject.username, FIXTURE_YEAR);
  await writeFile(join(into, `${name}.png`), await renderShareCard(shared));
  const image = roadCardSvg(roadCardDrawing(shared.card, FIXTURE_YEAR), faces);
  await writeFile(join(into, `${name}-share.png`), new Resvg(image).render().asPng());
}
