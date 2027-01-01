/**
 * Where everything lives:
 *   world/<cell>/places.json     the places of one 1 x 1 degree cell (lib/cell.js), e.g. world/n16e108/
 *   world/<cell>/<model>.json    a model that only this cell uses
 *   models/<model>.json          shared models (family-*, or used in several cells)
 * Paths here are relative to the repo root and use "/".
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCell } from '../lib/cell.js';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const bytes = (path) => statSync(path).size;
export const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const list = (rel) => readdirSync(join(ROOT, rel), { withFileTypes: true }).filter((d) => !d.name.startsWith('.')).sort((a, b) => (a.name < b.name ? -1 : 1));

/** Reads the tree: every cell, every model, and every path that is not where it may be. */
export function scan() {
  const cells = new Map(); // dir -> has places.json
  const models = new Map(); // id -> path
  const errors = [];
  const model = (name, path) => {
    const id = name.slice(0, -5);
    if (models.has(id)) errors.push(`${path}: the model id is also used by ${models.get(id)}`);
    else models.set(id, path);
  };
  const isModel = (d) => d.isFile() && d.name.endsWith('.json') && KEBAB.test(d.name.slice(0, -5)) && d.name !== 'index.json';
  for (const d of list('models')) {
    if (d.name === 'index.json') continue;
    if (isModel(d)) model(d.name, `models/${d.name}`);
    else errors.push(`models/${d.name}: models/ holds only <model-id>.json files`);
  }
  for (const c of list('world')) {
    const dir = `world/${c.name}`;
    if (!c.isDirectory() || !isCell(c.name)) {
      errors.push(`${dir}: world/ holds only cell folders like n16e108 (npm run where -- <lat> <lon>)`);
      continue;
    }
    cells.set(dir, false);
    for (const d of list(dir)) {
      if (!isModel(d)) errors.push(`${dir}/${d.name}: a cell folder holds only places.json and <model-id>.json files`);
      else if (d.name === 'places.json') cells.set(dir, true);
      else model(d.name, `${dir}/${d.name}`);
    }
  }
  return { cells, models, errors };
}

const { models } = scan();
export const modelIds = () => [...models.keys()].sort((a, b) => (`${a}.json` < `${b}.json` ? -1 : 1));
export const modelPath = (id) => join(ROOT, models.get(id) ?? `models/${id}.json`);

/** structures/<id>.json: ordinary big things (FORMAT.md). No place uses them and no list holds them. */
export const structurePath = (id) => join(ROOT, 'structures', `${id}.json`);
export const structureNames = () => list('structures').map((d) => d.name);
