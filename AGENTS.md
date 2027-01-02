# Drawing a landmark

Read `FORMAT.md` first. `world/n48e002/eiffel-tower.json` is a good example.

Places are in `world/<cell>/places.json`, where the cell is the 1 x 1 degree square of the coordinate (`n16e108`; `npm run where -- <lat> <lon>` names it). A model that one cell uses lives in the same folder; models used in several cells, and all `family-*` ones, are in `models/`.

1. Find the row in `WANTED.md` (it names the folder) or in a `places.json`: real size, height, and what makes the building recognisable. If the place is missing, add a row (README, "Add a place near you") and check its coordinate on OpenStreetMap.
2. List the 3 to 6 features that people know it by, and their real sizes. Look them up, do not guess.
3. **Look at the land before you draw**: `npm run ground -- <place id>` prints how the real ground falls under the footprint, as a grid in the model's own directions. Decide from it, and write the answer in the model's `note`:
   - flat (under about 12 m of fall, or flat in reality): draw the building alone, floor at `z = 0`;
   - real slope: step the parts down the slope, as they really stand;
   - fills or spans a valley (dam, high bridge): follow the true curve of the crest and set `level`;
   - stands on a rock or hill: draw what stands on it, not the hill, which is already there;
   - is the rock: see FORMAT.md, "The land is real".
4. Write `world/<cell>/<id>.json`: big volumes first, then the roof and towers, then details. Use `repeat`, `mirror` and `group` instead of long lists.
5. `node tools/check.mjs <id>` until it says ok, then `npm run ground -- <place id>` again: every `LOOK` is fixed, or the `note` says why it is right.
6. `node tools/shot.mjs <id>` and **look at the picture** (`.shots/<id>.png`). Top left and top right are the game's camera; they matter more than the slanted ones. Ask: would someone who does not know the file name recognise it?
7. Fix what is wrong and repeat 5 and 6, at least twice.
8. `npm run osm -- <place id>`: compares position, size and turn with the outline on OpenStreetMap. `LOOK` = open the map there and fix the row, unless the outline is only a part of the building. It cannot tell which side the front is on.
9. `npm run index`, then commit the model, the `places.json` if it changed, `index/places.json`, `models/index.json` and `WANTED.md`.

Rules: only JSON in `models/` and `world/`; never copy a model or drawing that belongs to someone else; do not change `lib/` or `tools/` in the same pull request as a model.

Common mistakes: a model made as if the Earth were flat (an invented rectangular base, its own hill on top of the real one, houses made up at the foot of a dam; about one in three of the first 570 had it), trees, lawns or ponds around the building (a model holds only the landmark itself, see FORMAT.md), flat grey roofs (the roof is most of what the player sees), a missing `$roof` colour in family models, everything the same colour, parts that hang in the air, details smaller than 0.5 m.
