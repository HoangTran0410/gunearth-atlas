import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const modelIds = () => readdirSync(join(ROOT, 'models')).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => basename(f, '.json')).sort();
export const modelPath = (id) => join(ROOT, 'models', id + '.json');
export const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const bytes = (path) => statSync(path).size;
export const placeFiles = () => readdirSync(join(ROOT, 'places')).filter((f) => f.endsWith('.json')).sort();
