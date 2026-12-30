---
name: new-landmark
description: Draw a famous building as a JSON model for the game, look at it from the game camera and correct it. Use when someone wants to add or improve a landmark in this repo.
argument-hint: "[landmark id or name]"
---

Draw this landmark: $ARGUMENTS

If nothing is named, propose three rows from `WANTED.md` and let the user choose.

Follow the steps in `AGENTS.md`. After `node tools/shot.mjs <id>`, open the picture with the Read tool and judge it yourself before you show it. When it is good, tell the user to run `npm run view` and open `http://localhost:4173/viewer/#<id>` to walk round it. Do not open a pull request without asking.

Places are sorted by coordinate (`world/<cell>/places.json`, `npm run where -- <lat> <lon>` names the cell); a new model used by that cell only goes in the same folder.
