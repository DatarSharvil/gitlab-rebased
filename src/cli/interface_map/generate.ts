import { writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { logger } from '../logger';
import { interfaceMap, MAP_FILE } from './map';
import { render } from './render';

/**
 * Rewrites the data interface map from the code it describes. Run it when a published field, a
 * projection or a page changes; `src/rules/interface_map.test.ts` says so when it is needed.
 */
const map = await interfaceMap();
await writeFile(MAP_FILE, render(map));

const fields = map.files.reduce((count, { rows }) => count + rows.length, 0);
logger.success(`Wrote ${fields} published fields into ${relative(process.cwd(), MAP_FILE)}`);
logger.info(`  ${map.islands.length} islands read them, through ${map.projections.length} projections`);

if (map.unread.length > 0) {
  logger.warning(`  ${map.unread.length} fields are read by nothing at all`);
}
