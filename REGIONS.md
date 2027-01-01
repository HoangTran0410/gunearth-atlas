# Region format

What makes a street recognisable as *here* and nowhere else, away from any landmark: the ground, the houses, the roofs, the trees, the things on the pavement, the things inside a home. Facts, colours and shares only: no code, no pictures. Seen from above at a slant, so **ground and roofs matter most**, then things taller than a person, then colours of walls.

Units are metres, colours `#rrggbb` as they look in daylight (dusty and faded, not the paint tin).

## `regions/<id>.json`

```json
{
  "format": 1,
  "id": "hoi-an",
  "name": "Hoi An and the old towns of central Vietnam",
  "vi": "Hội An và phố cổ miền Trung",
  "base": "vietnam",
  "area": [[[16.0, 108.2], [16.0, 108.5], [15.7, 108.5], [15.7, 108.2]]],
  "tell": ["yellow lime walls", "brown yin-yang tiles", "silk lanterns over the lane"],
  "paves": [{ "kind": "stoneSlabs", "colors": ["#8d877b"], "w": 3, "where": "lane" }],
  "kerb": { "color": "#b9b5aa" },
  "roads": { "tint": "#ffffff", "mid": "#d8b04a" },
  "walls": [{ "color": "#e8b84a", "skin": "plaster", "w": 5 }],
  "roofs": [{ "kind": "gable", "cover": "yinYangTiles", "colors": ["#6e4a3c"], "slope": 0.6, "w": 5 }],
  "homes": [{ "kind": "tubeHouse", "w": 4, "lot": [4, 6, 15, 30], "floors": [1, 2], "gap": 0, "look": "shop in front, small court in the middle" }],
  "windows": ["woodShutters"],
  "trees": [{ "kind": "arecaPalm", "w": 3 }],
  "shrubs": [], "street": [], "yard": [], "crops": [],
  "home": [{ "kind": "ancestorAltar", "room": "living", "w": 3 }],
  "sources": ["https://..."]
}
```

- `area`: rough rings of `[lat, lon]` (3 to 64 points, none across the 180th meridian). Where two areas with street and house lists overlap, the **smaller** one wins; so a large area may be generous and a city lies on top of it.
- `base`: the base look (or region) it falls back to. A file lists only what differs from it; a list that is given replaces the list of the base. A file without `base` is complete.
- `w`: how common, 0.2 (now and then) to 10. `where` of a pave: `walk` (default), `lane`, `square`, `seafront`, `yard`.
- `tell`: the 3 to 6 things a traveller would name. Everything in it must appear in a list below.
- `room`: `living`, `bed`, `kitchen`, `bath`, `any`.
- `skin`: `plaster`, `brick`, `boards`, `stone`, `panel`, `glass`, `mud`, `metal`, `tiles`. Roof `kind`: `gable`, `hip`, `pyramid`, `sweep`, `mansard`, `flat`, `shed`, `cone`, `vault`, `dome`.

## `things/<id>.json`

One file for every `kind` that a region uses and that is not on the list of common things in `regions/common.json`.

```json
{
  "id": "ancestorAltar", "name": "Ancestor altar", "vi": "Bàn thờ gia tiên",
  "group": "home", "size": [1.6, 0.6, 1.3], "colors": ["#6e3b24", "#c9a13b"],
  "look": "dark red lacquer table, two candlesticks and an incense bowl on top, framed photo behind",
  "above": "a dark red bar with three gold dots", "solid": true, "rank": 1
}
```

`group`: `pave`, `roof` (a cover), `homes`, `window`, `tree`, `shrub`, `street`, `yard`, `crop`, `home`. `above`: what the camera sees from the top. `rank`: 1 = without it the region is not recognisable, 2 = helps much, 3 = nice to have. A pave or cover gives the size of one stone or tile and its pattern in `look`.

`always` and `local` are two more fields a region may carry. Unlike the lists above they are **not** handed down through `base`: see below.

## Looks everywhere: areas, not countries

Nothing is keyed by country. Countries merge, split and are renamed, and a border is rarely where the houses change. Everything has an `area` on the map, and an area is named after a place or a people's way of building, not after a state. Draw its edge where the look changes (a mountain range, a river plain, a coast), not along a border.

```
regions/<id>.json      areas of the map, of three kinds (below)
bases/<id>.json        the few general looks (vietnam, paris, latin ...)
bases/common.json      what they share: climates, where a plant lives, the plain house, the list of names
animals/<id>.json      one file per species: where it lives
```

The three kinds of area:

- **A region with lists** (`paves`, `walls`, `roofs`, `homes`, `trees` ...), as above. It needs `tell` and `sources`. The smallest one round a place wins.
- **A large area that says which base look stands there**: `id`, `name`, `vi`, `base`, `area`. It counts only where no region with lists lies; the smallest one wins. Every place on land is inside at least one.
- **An area that lays something over the look under it**: `above` (roofs, walls, things on roofs) and/or `roads` (paint). All such areas round a place apply, the largest first, so a smaller one wins field by field.

```json
{
  "format": 1,
  "id": "jutland-and-danish-isles",
  "name": "Jutland and the Danish islands",
  "vi": "Jutland và các đảo Đan Mạch",
  "area": [[[54.8, 8.0], [57.8, 8.0], [57.8, 11.0], [56.0, 12.7], [54.5, 12.0]]],
  "above": {
    "town": {
      "roofs": [{"kind": "gable", "w": 8, "colors": ["#b4462c", "#c4582f"], "slope": 1}],
      "walls": [{"color": "#b8583c", "skin": "brick"}, {"color": "#e8c060", "skin": "plaster"}]
    }
  },
  "roads": {"mid": "#e2b53c", "gutter": {"color": "#d8b83c", "width": 1.8, "lines": 1}}
}
```

- `above`: the houses seen from above, for `town`, `village` and `tower`. Fields, each replacing the same field of the layer below: `roofs`, `walls`, `things` (what stands on roofs), `per` (things per 100 square metres of flat roof), `onSlope` (share of sloped roofs with a thing on them), `rim` (colour of the edge of a flat roof), `ridge` (colour of the cap of a ridge). What `town` says also holds for villages and towers that say nothing; a tower takes only the flat roofs of the town.
- Roof `kind`: `flat`, `court`, `gable`, `hip`, `shed`, `mansard`, `cone`, `dome`. `cover`: `clayTiles`, `metalSheet`, `thatch`, `slate`, `roundTiles`, `earthRoof` (left out = the usual of the base). `slope` is rise over half span.
- Walls all count the same: repeat one to make it more common.
- `roads`: `mid` colour of the centre line, `gutter` lines along both kerbs (`width` in map pixels, 24 = 1 m; `lines` 1 or 2).

The layers, the later one winning: `plainAbove` of `bases/common.json`, `above` of the base, `above` of the areas round the place, the `roofs` and `walls` of the region, `always` of the region or base.

### `bases/<id>.json`

`above` as for an area. `plants`: what grows and stands where (`trees`, `shrubs`, `street`, `yard`, `crops`, `wild`, and `pole`: the kind of pole with wires, `w` 4 and more = nearly every street has them). A region's own `trees`, `shrubs`, `street`, `yard` and `crops` replace these.

`always` (also in region files): like `above`, but it wins over the areas and the region's roofs.

`ice: true`: an ice cap. Nothing grows there, nobody keeps a shop, a stall, a street garden or street furniture, and few people are out; only what its `local` lists name stands there.

`local` (also in region files): street things that are typical of a place and take the place of part of the common ones (`localShare` of them), so no street gets fuller. `street`, `yard`, `park`: lists of `kind` and `w`. `market`: stalls of a marketplace. `camp`: what a camp in the open country is pitched with (the first kind always, three of the others by chance). `lamp`: `{"kind", "share"}` of the lamps. `drop`: common things the local ones stand in for. A region without `local` takes its base's.

### Add an area near you

1. Write `regions/<id>.json` with `format`, `id`, `name`, `vi` and `area`; then only what a traveller would see is different: most often `above.town.roofs` and `walls`, or full lists (with `tell` and `sources`).
2. A new kind of street thing or plant must first be on the list in `bases/common.json` `names` (or be in `things/`).
3. `npm run check`.

## `animals/<id>.json`

Who lives where. An animal lives in many parts of the world, so each file lists its ranges, natural or farmed, roughly. The animals of a place are all species with a range that covers it, its climate and the kind of ground.

```json
{
  "format": 1,
  "id": "peacock",
  "name": "Peacock",
  "vi": "Công",
  "lives": [
    {"area": [[[8, 70], [30, 68], [30, 90], [20, 92]]], "climates": "RSTC", "habitats": ["wood", "wild"], "w": 3},
    {"area": [[[8, 70], [30, 68], [30, 90], [20, 92]]], "habitats": ["park", "village"], "w": 1}
  ]
}
```

- `area`: rings as above, or `"everywhere"`.
- `climates` (left out = any): Koeppen groups, simplified: `R` rainforest, `S` savanna, `D` hot desert, `W` cold desert, `T` steppe, `M` mediterranean, `C` temperate, `K` continental, `B` subarctic, `N` tundra, `I` ice.
- `habitats`: `town`, `village`, `farm`, `park`, `wood`, `shore`, `wild` (open country), `swamp` (hunters in water).
- `w`: how common, up to 10. **The first entry that fits** the place, climate and habitat counts, so put the narrow ones first; `"w": 0` = not here (no wolves on the British Isles).

### Add an animal near you

1. Open `animals/<id>.json` of the species and add a line to `lives` with a ring round your part of the world, above any wider line it should beat.
2. A species the game does not have yet needs its `id` on the list in `bases/common.json` `names.animals`, and the game needs a drawing for it.
3. `npm run check`: every place on land must still have a few animals in every habitat and climate.
