---
name: new-landmark
description: Draw a famous building as a JSON model for the game, look at it from the game camera and correct it. Use when someone wants to add or improve a landmark in this repo.
argument-hint: "[landmark id or name]"
---

Draw this landmark: $ARGUMENTS

If nothing is named, propose three rows from `WANTED.md` and let the user choose.

Follow the steps in `AGENTS.md`, all of them and in that order. Two that must never be skipped:

1. **The land first.** Run `npm run ground -- <place id>` before you write a single part, and tell the user in one line what the land does there (flat, slope, valley, on a rock) and how the model answers it. The picture of `shot.mjs` has a flat floor: a model that looks right there can still float, be buried or cover a canyon in the game.
2. **The land again at the end.** Run it once more on the finished model. A `LOOK` left over without a reason in `note` means it is not done. Never add a name to `tools/ground-known.txt`.

Anything that follows the terrain (dam, wall, bridge, castle on a rock, terraces) also has to be seen on its real ground, in the game's 3D view, before you call it finished. If you cannot open it, say so.

After `node tools/shot.mjs <id>`, open the picture with the Read tool and judge it yourself before you show it. When it is good, tell the user to run `npm run view` and open `http://localhost:4173/viewer/#<id>` to walk round it. Do not open a pull request without asking.

Places are sorted by coordinate (`world/<cell>/places.json`, `npm run where -- <lat> <lon>` names the cell); a new model used by that cell only goes in the same folder.
