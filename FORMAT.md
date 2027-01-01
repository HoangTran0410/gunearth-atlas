# Model format

One JSON file per model: `world/<cell>/<id>.json` when one cell uses it, `models/<id>.json` when several do (all `family-*` models). Ids are unique in the whole repo. No code, no textures. `lib/validate.js` is the exact rule book, `npm run check` runs it.

Units are **metres**. `x` runs along the building, `y` across it (**+y points down the screen**, towards the viewer), `z` is up. The middle of the footprint is `[0, 0]`, the ground is `z = 0`. The main front faces `+y` unless `"front": "+x"`.

```json
{
  "format": 1,
  "id": "my-tower",
  "name": "My Tower",
  "size": [20, 20],
  "height": 45,
  "colors": { "stone": "#cfc6b0" },
  "parts": [
    { "t": "box", "size": [20, 20, 30], "color": "$stone", "mat": "stone" },
    { "t": "roof", "at": [0, 0, 30], "size": [21, 21], "h": 15, "kind": "pyramid", "color": "#7a4030", "mat": "tiles" }
  ]
}
```

## Top level

| field | meaning |
|---|---|
| `size`, `height` | real footprint `[length, width]` and height. The parts must match them. |
| `colors` | names for colours, used as `"$name"`. `$wall` and `$roof` are filled in by the place (family models use them). |
| `open` | people walk under or through it (arches, towers on legs, statues on a square). Then list `solids`. |
| `solids` | what blocks a person: `{ "pts": [[x, y], ...] }` or `{ "at": [x, y], "r": n }`. Without it the whole footprint does. |
| `footprint` | outline `[[x, y], ...]` when it is not a rectangle. |
| `author`, `source`, `note` | plain text. |
| `facts` | things worth knowing about the real place: `{ "en": ["..."], "vi": ["..."] }`, 1 to 6 short sentences, the same ones in both languages, in your own words and checked. A place that stands in a `family-*` model has its `facts` in its row of `places.json`. |

## Parts

| `t` | own fields |
|---|---|
| `box` | `size: [x, y, z]`, `taper` (size of the top: `0` a point, `1` straight, or `[x, y]`), `top` (colour of the top) |
| `poly` | `pts`, `h`, `taper`, `top`: any outline pulled up |
| `cyl` | `r`, `r2` (top radius), `h`, `sides` |
| `dome` | `r`, `h`, `kind`: `half`, `onion`, `pointed`, `bell`; `sides` |
| `lathe` | `profile: [[radius, z], ...]` from bottom to top, `sides` |
| `roof` | `size: [x, y]`, `h`, `kind`: `gable` (ridge along x), `hip`, `pyramid`, `sweep` (curved, corners up: East Asia); `ridge` (0 to 1), `up`, `gable` (colour) |
| `beam` | `a`, `b` (two points), `w`, `w2`: a square bar, for lattices, cables, masts |
| `tube` | `path: [[x, y, z], ...]`, `r` (one radius, or a list with one per point; `0` = a tip), `sides` (10), `smooth` (pieces between two points, 4; `1` = straight): a round pipe through the points, for necks, tails, cables, slides |
| `slab` | `pts: [[x, z], ...]`, `d`: an upright outline, `d` thick |
| `arch` | `size: [x, y, z]`, `open: [width, height]`, `count`, `flat`: a wall with round (or flat) openings |
| `mesh` | `verts: [[x, y, z], ...]`, `faces: [[i, j, k, ...], ...]`: free shapes. Points of a face run clockwise when seen from outside on the screen; if a face is missing in the picture, turn its order round. |
| `group` | `parts`: move, turn or copy several parts together |

Every part may have `at: [x, y, z]`, `turn` (degrees, clockwise on the screen), `scale`, `color`, `mat`, `storey` (metres per floor for `windows` / `glass`), `note`, and copies:

- `"mirror": "x"`, `"y"` or `"xy"`: also at the mirrored place.
- `"repeat": { "ring": 8 }`: copies around the origin (`from`, `arc` in degrees). The part's own `at` is its place in the first copy.
- `"repeat": { "grid": [6, 4], "step": [5, 5], "hollow": true }`: rows, centred on the origin (`hollow` = only the outer ones: colonnades).

Materials: `plain`, `stone`, `brick`, `tiles`, `windows`, `glass`, `metal`, `gold`, `wood`, `grass`, `water`. `grass` is only for the pitch of a stadium (`"note": "pitch"`); `water` only for a basin that is built into the landmark.

**Only the landmark itself.** No trees, bushes, hedges, flowers, lawns, ponds, rivers, boats, cars, people or neighbours: the map around it draws those in its own style. A hill or rock that carries the building may stay, in the colour of rock or earth.

## Limits

9,000 triangles, 64 kB, 1,500 parts. Most models need 300 to 3,000 triangles.

## Structures

`structures/<id>.json` holds ordinary big things that stand anywhere (a water tower, a crane, a ferris wheel). They are not landmarks: no row in any `places.json`, no list, no `facts`. The format is the one above plus `"prop"` (the game's name for the thing; the id is the same in kebab-case). Limits: 250 parts (copies counted), 4,000 triangles, 3 kB gzipped, and the parts fill `size`.

What moves is a `group` of its own, marked in `note`, with `at` at the point it turns about. `rotor` is a wheel, sails, a canopy or a jib: one per structure, turning about the upright axis. `rotor lean=<degrees>` is a wheel or sails: its axle lies along y (upright wheel at `lean=0`) and is tipped up by that much, so that it reads as a circle from above; the points inside are written already leaned. `period=<seconds>` is one full turn; a rotor without it stands still; `shadowless` after it leaves what turns out of the shadow on the ground (thin sails: a still shadow under turning sails looks wrong). `gondola` goes round with the rotor but stays upright; its `at` is the point of the wheel it hangs from.

## Places

`world/<cell>/places.json` lists where models stand. A cell is a 1 x 1 degree square, named after its south-west corner like SRTM tiles: `n16e108` holds latitudes 16 to 17 and longitudes 108 to 109, `s34w059` holds -34 to -33 and -59 to -58 (both numbers are rounded down). `lib/cell.js` is the exact rule, `npm run where -- <lat> <lon>` prints the folder. Two places with the same model within 1 km are taken for the same place.

| field | meaning |
|---|---|
| `id`, `name`, `vi` | unique id, English name, Vietnamese name (optional) |
| `lat`, `lon` | the middle of the footprint |
| `model` | the model's id (usually the same as `id`). If nobody has drawn it yet, `family` is used and the place shows up in `WANTED.md`. |
| `size`, `h` | real footprint (along the model's x, along its y) and height; the model is stretched to them |
| `turn` | direction the model's x axis points in, degrees clockwise from east |
| `use` | what is inside: `worship`, `museum`, `office`, `civic` or `hotel` |
| `bare` | OpenStreetMap has no building there |
| `open` | as above |
| `wall`, `roof` | colours for a family model |
| `look` | what makes it recognisable |
| `globe` | `true`: too big to stand in a match (a mountain, a canyon). Shown on the globe and in the viewer only; the model is a compact scale piece, and the real size is told in its `facts`. |

## The lists

Written by `npm run index`, for pages and games that show many places without loading them all:

1. `index/places.json` first: `{"columns": [...], "cells": {"n16e108": [[id, name, vi, lat, lon, height, model], ...]}}`. `vi` is '' when it is the same as the name; `model` is 0 when the place still waits for one of its own. Enough for markers on a map and for a search box.
2. `world/<cell>/places.json` when a place is opened: size, turn, colours, the family model that stands in, what it looks like.
3. The model file when it is drawn. `models/index.json` has its path.

The cell of a coordinate is its south-west corner in whole degrees (`lib/cell.js`), so what is in view needs no list at all: ask for the cells that `index/places.json` has there.
