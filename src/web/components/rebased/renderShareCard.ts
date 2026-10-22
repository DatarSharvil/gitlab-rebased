import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import type { ShareCardFigures } from '../../figures/shareCard';
import { type ShareCardAssets, shareCardSvg } from './shareCard';

// satori reads neither woff2 nor a variable font: these are @gitlab/fonts instanced, subset and made TrueType.
const ASSETS = 'src/web/assets';

const bytes = async (name: string): Promise<ArrayBuffer> => {
  const read = await readFile(`${ASSETS}/${name}`);
  return read.buffer.slice(read.byteOffset, read.byteOffset + read.byteLength);
};

export const shareCardAssets = async (): Promise<ShareCardAssets> => ({
  sansRegular: await bytes('fonts/GitLabSans-Regular.ttf'),
  sansSemiBold: await bytes('fonts/GitLabSans-SemiBold.ttf'),
  monoRegular: await bytes('fonts/GitLabMono-Regular.ttf'),
});

export const renderShareCard = async (figures: ShareCardFigures): Promise<Buffer> =>
  new Resvg(await shareCardSvg(figures, await shareCardAssets())).render().asPng();
