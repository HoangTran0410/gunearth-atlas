# Drawing a landmark

Read `FORMAT.md` first. `models/eiffel-tower.json` is a good example.

1. Find the row in `places/*.json` or `WANTED.md`: real size, height, and what makes the building recognisable. If the place is missing, add a row and check its coordinate on OpenStreetMap.
2. List the 3 to 6 features that people know it by, and their real sizes. Look them up, do not guess.
3. Write `models/<id>.json`: big volumes first, then the roof and towers, then details. Use `repeat`, `mirror` and `group` instead of long lists.
4. `node tools/check.mjs <id>` until it says ok.
5. `node tools/shot.mjs <id>` and **look at the picture** (`.shots/<id>.png`). Top left and top right are the game's camera; they matter more than the slanted ones. Ask: would someone who does not know the file name recognise it?
6. Fix what is wrong and repeat 4 and 5, at least twice.
7. `npm run index`, then commit the model, `models/index.json` and `WANTED.md`.

Rules: only JSON in `models/` and `places/`; never copy a model or drawing that belongs to someone else; do not change `lib/` or `tools/` in the same pull request as a model.

Common mistakes: flat grey roofs (the roof is most of what the player sees), a missing `$roof` colour in family models, everything the same colour, parts that hang in the air, details smaller than 0.5 m.
