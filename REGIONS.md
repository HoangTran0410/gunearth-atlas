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

- `area`: rough rings of `[lat, lon]` (4 to 12 points). Where two regions overlap the **smaller** one wins; so a country file may be generous and a city file lies on top of it.
- `base`: the region it falls back to. A file lists only what differs from it; a list that is given replaces the list of the base. A file without `base` is complete.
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
