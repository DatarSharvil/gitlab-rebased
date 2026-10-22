import { readFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import type { ShareCardFigures } from '../../figures/shareCard';
import { shareCardSvg } from './shareCard';

// satori cannot read woff2, so the packaged @gitlab/fonts file is subset and converted to TrueType.
const FONT = 'src/web/assets/fonts/GitLabSans-Black.ttf';

export const renderShareCard = async (figures: ShareCardFigures): Promise<Buffer> => {
  const font = await readFile(FONT);
  const svg = await shareCardSvg(figures, font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength));

  return new Resvg(svg).render().asPng();
};
