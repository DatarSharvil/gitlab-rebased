import { writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { logger } from '../run/logger';
import { interfaceMap, MAP_FILE } from './map';
import { render } from './render';

// src/rules/interface_map.test.ts fails when a published field, projection or page makes the map stale.
const map = await interfaceMap();
await writeFile(MAP_FILE, render(map));

const fields = map.files.reduce((count, { rows }) => count + rows.length, 0);
logger.success(`Wrote ${fields} published fields into ${relative(process.cwd(), MAP_FILE)}`);
logger.info(`  ${map.islands.length} islands read them, through ${map.projections.length} projections`);

if (map.unread.length > 0) {
  logger.warning(`  ${map.unread.length} fields are read by nothing at all`);
}
