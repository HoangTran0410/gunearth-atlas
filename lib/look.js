/** What applies where, by the rules of REGIONS.md. Pure functions: rows come from index/regions.json, files from the atlas. */
import { areaSize, inArea } from './area.js';

/** A list of one of these makes an area a region with streets of its own. */
export const DETAIL = ['paves', 'kerb', 'walls', 'roofs', 'homes', 'windows', 'trees', 'shrubs', 'street', 'yard', 'crops', 'home'];
/** 'region' = has lists, 'base' = only says which base look stands there, 'overlay' = lays something over the look under it. */
export const kindOf = (r) => (DETAIL.some((k) => r[k]) ? 'region' : r.base ? 'base' : 'overlay');

/** rows = [{id, kind, area, over}]; over = it has `above` or `roads`. */
export function atPoint(rows, lat, lon) {
  const here = rows.filter((r) => inArea(r.area, lat, lon)).map((r) => ({ ...r, size: areaSize(r.area) })).sort((a, b) => a.size - b.size);
  return {
    region: here.find((r) => r.kind === 'region') ?? null,
    base: here.find((r) => r.kind === 'base') ?? null,
    overlays: here.filter((r) => r.over).reverse(), // the largest first, so a smaller one wins
  };
}

/**
 * The files a region or base falls back to, itself first. load(dir, id) reads regions/<id>.json or bases/<id>.json.
 * An id of `base` is a general look in bases/, else another region.
 */
export async function chainOf(first, load, bases) {
  const chain = [first];
  for (let at = first; at.base && chain.length < 5; ) {
    at = bases.has(at.base) ? { dir: 'bases', ...(await load('bases', at.base)) } : { dir: 'regions', ...(await load('regions', at.base)) };
    chain.push(at);
  }
  return chain;
}

const PLANTS = ['trees', 'shrubs', 'street', 'yard', 'crops'];
/** Every list of a chain -> {key: {value, from}}; from = the file the value comes from. */
export function inherit(chain) {
  const out = {};
  const put = (key, value, from) => value !== undefined && !out[key] && (out[key] = { value, from });
  for (const f of chain) {
    for (const k of [...DETAIL, 'tell', 'local', 'roads', 'always', 'sources', 'note']) put(k, f[k], f);
    for (const k of PLANTS) put(k, f.plants?.[k], f);
    put('above', f.above, f);
  }
  return out;
}

const TYPES = ['town', 'village', 'tower'];
const FIELDS = ['roofs', 'walls', 'things', 'per', 'onSlope', 'rim', 'ridge'];
/** What `town` says also holds for villages and towers that say nothing; a tower takes only the flat roofs of the town. */
function said(layer, type, field) {
  const own = layer?.[type]?.[field];
  if (own !== undefined || type === 'town') return own;
  const town = layer?.town?.[field];
  if (type !== 'tower' || field !== 'roofs' || !town) return town;
  const flat = town.filter((r) => r.kind === 'flat');
  return flat.length ? flat : undefined;
}
/** The houses from above: the layers, the later one winning, field by field. */
export function layerAbove(layers) {
  const out = {};
  for (const type of TYPES) {
    out[type] = {};
    for (const field of FIELDS) for (const l of layers) out[type][field] = said(l, type, field) ?? out[type][field];
  }
  return out;
}

/**
 * The whole look of a place. region: its full file or null; base: the full file of the base area or bases/<id>.json;
 * overlays: full files, largest first; plain: plainAbove of bases/common.json.
 */
export async function lookOf({ region, base, overlays, plain }, load, bases) {
  let first = region;
  if (!first && base) first = base.dir === 'bases' ? base : base.base ? (bases.has(base.base) ? { dir: 'bases', ...(await load('bases', base.base)) } : await load('regions', base.base)) : base;
  const chain = first ? await chainOf(first, load, bases) : [];
  const lists = inherit(chain);
  const down = [...chain].reverse(); // the look it falls back to first, itself last
  const above = layerAbove([
    plain,
    ...down.map((f) => f.above),
    ...overlays.map((o) => o.above),
    { town: { roofs: lists.roofs?.value, walls: lists.walls?.value } },
    ...down.map((f) => f.always),
  ]);
  return { chain, lists, above };
}

/**
 * The first entry of a species that fits the place and habitat counts. Climate is not in the atlas, so an entry with climates may or
 * may not fit: `sure` = the weight without any climate condition (0 = none), `only` = the entries that need a climate.
 */
export function livesAt(animal, habitat, lat, lon, within = (l) => l.area === 'everywhere' || inArea(l.area, lat, lon)) {
  const only = [];
  for (const l of animal.lives) {
    if (!l.habitats.includes(habitat) || !within(l)) continue;
    if (l.climates === undefined) return { sure: l.w, only };
    only.push(l);
  }
  return { sure: 0, only };
}
