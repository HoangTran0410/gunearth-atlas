# GunEarth atlas

Hand-made 3D models of the world's famous buildings, for [GunEarth](https://gunearth.pages.dev), a top-down game that you can play on the real map of the Earth. A model is one small JSON file. The game puts it at the real place.

**[Open the viewer](https://hoangtran0410.github.io/gunearth-atlas/viewer/)**: it shows everything in the atlas, in English or Vietnamese.

- **East Sea** (`sea/east-sea.json`): the 183 names of islands and reefs of Hoàng Sa and Trường Sa (Việt Nam), from Circular 33/2024/TT-BTNMT, used by the maps in place of the labels of the map tiles (`lib/eastsea.js`).
- **Landmarks** (`#/landmarks/<id>`): the models on the world map; walk round one with the game's camera.
- **Regions** (`#/regions/<id>`): the areas on a map, what their ground, roofs, homes, trees and things look like, and a street corner drawn from that data.
- **Animals** (`#/animals/<id>`): where each species lives, and who lives at a point you tap.
- **Things** (`#/things/<id>`): every thing, to scale beside a person.

It is plain ES modules with no build step: `npm run view`, then open <http://localhost:4173>.


`bases/` holds the general looks of houses, streets and plants, `animals/` says where each species lives. `regions/` and `things/` say what makes each part of the world look like itself away from the landmarks (ground, houses, roofs, trees, street things, homes): see [REGIONS.md](REGIONS.md).

## Where things are

```
world/<cell>/places.json     the places in one 1 x 1 degree square, e.g. world/n16e108/
world/<cell>/<model>.json    models that only this square uses
models/                      shared models (family-*)
index/places.json            every place as one short row, by cell: load this first, the rest when it is needed
models/index.json            every model: name, size, path
```

The folder comes from the coordinate alone, so no border or province change ever moves a file.

## Add a place near you

No drawing needed: a place can use a ready-made `family-*` model.

1. Find `lat`, `lon`: on [openstreetmap.org](https://www.openstreetmap.org) right click the middle of the building, "Show address".
2. `npm run where -- 16.0611 108.2272` prints your folder. If it is new, create its `places.json` holding `[]`.
3. Copy a row from any `places.json` and change it. Give it a new `id`, set `model` to the same id and `family` to the closest model in `models/` (for example `family-church`).
4. `size` is `[length, width]` and `h` the height, in metres (the "Measure distance" tool of any map helps). `turn` is the direction of the length, degrees clockwise from east. `look` says what makes it recognisable, `use` is `worship`, `museum`, `office`, `civic` or `hotel`.
5. `npm run check`, then open a pull request.

## Draw a landmark

1. Pick a place from [WANTED.md](WANTED.md), or any other real landmark (add its row first).
2. Fork and clone this repo. You need Node 18 or newer, nothing to install.
3. `npm run view`, open <http://localhost:4173>.
4. Write `world/<cell>/<id>.json`, next to its row ([FORMAT.md](FORMAT.md)). The viewer reloads it every second.
5. `npm run check`, then open a pull request.

### With an AI

Open the repo in Claude Code and type `/new-landmark big-ben`. Other tools: tell them to follow [AGENTS.md](AGENTS.md). `node tools/shot.mjs <id>` gives the AI a picture of its own work from four sides, so it can correct itself.

## Commands

| command | does |
|---|---|
| `npm run view` | the playground on your computer |
| `npm run check` | checks every model and place |
| `npm run shot -- <id>` | picture of a model in `.shots/` |
| `npm run where -- <lat> <lon>` | the folder of a coordinate |
| `npm run index` | rewrites the lists in `index/` (places, regions, animals, things), `models/index.json` and `WANTED.md` |

## What makes a good model

- You recognise it **from above** and from the south, because that is how the game shows it. Towers, domes and roof shapes matter most.
- Real proportions. Exaggerate small features a little (a thin spire, a clock face).
- Draw it yourself from photos and plans. Do not convert models or drawings that belong to someone else. Do not copy outline coordinates from OpenStreetMap: build the shape from lengths, widths, angles and counts.
- No advertising, no text that insults anyone, and places of worship are shown with respect.

## Licence

Models, places and tools: [CC0](LICENSE). Use them anywhere. By opening a pull request you agree that your work is CC0 too. Positions were checked against [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL) and [Wikidata](https://www.wikidata.org) (CC0). Sizes and heights come from published figures (each model's `source`) and measurements taken on OpenStreetMap. Outlines are our own simplified shapes, not OpenStreetMap geometry.
