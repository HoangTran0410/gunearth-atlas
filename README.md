# Tessrift landmarks

Hand-made 3D models of the world's famous buildings, for [Tessrift](https://gungame2.pages.dev), a top-down game that you can play on the real map of the Earth. A model is one small JSON file. The game puts it at the real place.

**[Open the viewer](https://hoangtran0410.github.io/tessrift-landmarks/viewer/)** and walk round a model with the game's camera.

## Add a landmark

1. Pick a place from [WANTED.md](WANTED.md), or any other real landmark.
2. Fork and clone this repo. You need Node 18 or newer, nothing to install.
3. `npm run view`, open <http://localhost:4173>.
4. Write `models/<id>.json` ([FORMAT.md](FORMAT.md)). The viewer reloads it every second.
5. `npm run check`, then open a pull request.

### With an AI

Open the repo in Claude Code and type `/new-landmark big-ben`. Other tools: tell them to follow [AGENTS.md](AGENTS.md). `node tools/shot.mjs <id>` gives the AI a picture of its own work from four sides, so it can correct itself.

## Commands

| command | does |
|---|---|
| `npm run view` | the playground on your computer |
| `npm run check` | checks every model and place |
| `npm run shot -- <id>` | picture of a model in `.shots/` |
| `npm run index` | rewrites `models/index.json` and `WANTED.md` |

## What makes a good model

- You recognise it **from above** and from the south, because that is how the game shows it. Towers, domes and roof shapes matter most.
- Real proportions. Exaggerate small features a little (a thin spire, a clock face).
- Draw it yourself from photos and plans. Do not convert models or drawings that belong to someone else.
- No advertising, no text that insults anyone, and places of worship are shown with respect.

## Licence

Models, places and tools: [CC0](LICENSE). Use them anywhere. By opening a pull request you agree that your work is CC0 too. Coordinates and building sizes were checked against [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL).
