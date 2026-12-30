#!/usr/bin/env node
/** npm run where -- <lat> <lon>: the folder a place goes in. Creates nothing. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cellOf } from '../lib/cell.js';
import { ROOT } from './files.mjs';

const [lat, lon] = process.argv.slice(2).map((v) => Number(v.replace(/,$/, '') || NaN));
if (!(Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) {
  console.error('usage: npm run where -- <lat> <lon>     e.g. npm run where -- 16.0611 108.2272');
  process.exit(1);
}
const dir = `world/${cellOf(lat, lon)}`;
console.log(`${dir}/places.json  ${existsSync(join(ROOT, dir)) ? '(there already)' : '(new folder: start the file with [])'}`);
