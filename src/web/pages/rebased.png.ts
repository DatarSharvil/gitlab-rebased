import type { APIRoute } from 'astro';
import { readPublishedData } from '~/cli/published_data';
import { renderShareCard } from '../components/rebased/renderShareCard';
import { theRun } from '../components/theRun';
import { shareCardFigures } from '../figures/shareCard';
import { storyData } from '../projections/storySources';

export const GET: APIRoute = async () => {
  const png = await renderShareCard(
    shareCardFigures(storyData(await readPublishedData()), theRun.year, theRun.instanceUrl),
  );

  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
