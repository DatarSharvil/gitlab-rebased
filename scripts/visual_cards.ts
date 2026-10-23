import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderShareCard } from '../src/web/components/rebased/renderShareCard';
import { shareCardOf } from '../src/web/figures/shareCard';
import {
  EDGE_CASES,
  FIXTURE_YEAR,
  FIXTURES,
  type StoryFixture,
  withheld,
} from '../src/web/index/frames/figureFixtures';

const into = process.argv[2];

if (into === undefined) {
  console.error('Name the directory to write the cards into: tsx scripts/visual_cards.ts <directory>');
  process.exit(2);
}

const CARDS: Record<string, StoryFixture> = {
  ...FIXTURES,
  nothingMerged: { ...FIXTURES.guardian, figures: EDGE_CASES.nothingMerged },
  archetypeWithheld: { ...FIXTURES.maximum, capabilities: withheld('diffStats') },
};

await mkdir(into, { recursive: true });
for (const [name, { subject, figures, capabilities }] of Object.entries(CARDS)) {
  const card = shareCardOf({ ...figures, capabilities }, subject.username, FIXTURE_YEAR);
  await writeFile(join(into, `${name}.png`), await renderShareCard(card));
}
