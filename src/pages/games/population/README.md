# Docents: a population from one kit

Behind the games page "docents" (`GamesPopulation.jsx`). No docent is stored as a finished
model. The browser assembles each one from a shared kit and its own list of genes (ADR-0027).

| File | What it does |
| --- | --- |
| `KitFile.js` | Reads the kit: one reference body, and what each gene does to it. |
| `KitGenes.js` | Adds the genes up into a shape, paints it in layers. |
| `KitHair.js` | Grows head hair by rule, in every state it can take. A port of `skills/character-archetype/scripts/hairdo.py` and `build_character.hairstyle`: keep them in step. |
| `KitSwatch.js` | The coloured swatch: a ribbon from one thin row, its place on the skull, and everything it does, worked out every frame. It is alive between movements too (`alive` in `play`). Data in `game/characters/docents/swatches.json` (ADR-0029). |
| `KitHairMaterial.js` | Draws thousands of strands from a few guide curves, on the graphics card, and the glow and sparkle of the swatch. |
| `KitMath.js` | What the hair modules share. |
| `KitMovement.js` | Plays the species' shared movements; rules fit them to the individual (straight wrists, fingertips that meet). |
| `KitCharacter.js` | Puts one individual together as three.js objects. |
| `PopulationScene.js` | The 3D view: one docent, or all of a world. |
| `PopulationReview.js`, `PopulationControls.jsx`, `PopulationApi.js`, `PopulationStyles.jsx` | Changes and verdicts, the characteristics panel, the service, the looks. |

A docent is called by the code of its torch room, `W5-N2b` (`@fracto/sdk/game/RoomCodes.js`, ADR-0030).

Data comes from the asset service, `environment-catalog/populations/docent`. The generated
population is never changed here: a review is saved beside it, per docent.

**Nothing here names a characteristic**, except the hair and swatch rules. A new gene, colour layer, material or
movement in the kit appears by itself, with its slider. Only a new kind of hair behaviour,
colour operation or movement rule needs code.

Coordinates in the kit are Blender's: x left, -y front, z up. `KitCharacter` turns the finished figure.
A face carries 52 face shapes; in a family view they are left out, which saves most of its memory.

Tests: `node --test test/population_kit.test.js test/population_review.test.js test/population_swatch.test.js`.
