# Docents: a population from one kit

Behind the games page "docents" (`GamesPopulation.jsx`). No docent is stored as a finished
model. The browser assembles each one from a shared kit and its own list of genes (ADR-0027).

| File                                                                                        | What it does                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `KitFile.js`                                                                                | Reads the kit: one reference body, and what each gene does to it.                                                                                                                                                                                                                                                                           |
| `KitGenes.js`                                                                               | Adds the genes up into a shape, paints it in layers.                                                                                                                                                                                                                                                                                        |
| `KitHair.js`                                                                                | Grows head hair by rule, in every state it can take. A port of `skills/character-archetype/scripts/hairdo.py` and `build_character.hairstyle`: keep them in step.                                                                                                                                                                           |
| `KitSwatch.js`                                                                              | The coloured swatch: a ribbon from one thin row at the hairline, which flows with the hair beside it, a moment ahead, and acts alone only for a reason (point, wipe the brow, lie over an ear, ripple). Worked out every frame. Its channels, like those of the face, are what a conversation is to set live: `extra` in `play` and `show`. |
| `KitHairMaterial.js`                                                                        | Draws thousands of strands from a few guide curves, on the graphics card, and the glow and sparkle of the swatch.                                                                                                                                                                                                                           |
| `KitEyes.js`, `KitBrows.js`                                                                 | Round eyeballs, with the iris laid on the ball and the shade of the lids; and the docents' own way of raising a brow, in place of the model's.                                                                                                                                                                                              |
| `KitMath.js`                                                                                | What the hair modules share.                                                                                                                                                                                                                                                                                                                |
| `KitMovement.js`                                                                            | Plays the species' shared movements; rules fit them to the individual (straight wrists, fingertips that meet).                                                                                                                                                                                                                              |
| `KitScript.js`                                                                              | Reads and plays scripts: movements, and other scripts, one after the other, each from where the last one ended.                                                                                                                                                                                                                             |
| `KitCharacter.js`                                                                           | Puts one individual together as three.js objects.                                                                                                                                                                                                                                                                                           |
| `PopulationScene.js`                                                                        | The 3D view: one docent, or all of a world.                                                                                                                                                                                                                                                                                                 |
| `TeamStage.js`, `StageFloor.js`                                                             | Where a team stands, from the plans in `@fracto/sdk/game/WorldLayouts.js`; the tiers and carpets under it.                                                                                                                                                                                                                                  |
| `PopulationTree.js`                                                                         | The tree Torch / World / docent and its selection keys. A folder stands for a team, shown together.                                                                                                                                                                                                                                         |
| `PopulationReview.js`, `PopulationControls.jsx`, `PopulationApi.js`, `PopulationStyles.jsx` | Changes and verdicts, the characteristics panel, the service, the looks.                                                                                                                                                                                                                                                                    |

A docent is called by the code of its torch room, `W5-N2b` (`@fracto/sdk/game/RoomCodes.js`, ADR-0030).

Everyone stands on the pedestal of their torch room (`../pedestal/`), with a strip of carpet in front. A team stands in straight lines whose heights and distances from
front to back are those of the torch room's plan (`TeamStage.js`); the worlds of one torch have a line each, as their rings. A team arrives line by line, in the
light of the torch's colour, with the species' movement "drop"; "Arrive again" repeats it, and choosing "drop" plays it over and over. "hop" ends in the middle of
the carpet and rests there before it begins again. With "reduced motion" set in the system, arrivals are only the light.

The light is low and even on purpose: the skin has one tone from brow to chest, but under a high lamp the chest looks much brighter than the wide,
downward-facing jaw, as if it were another skin. Compare skin tones in even light before changing a colour.

**Scripts** (root ADR-0031) are chosen in the same list as movements. The steps are shown in order; choosing one plays from just before it, to see how it is
reached. In a team everyone follows a moment behind the one before. The whole-figure view takes in the script's whole way, the head view goes along.
A script is a file in the asset service's `populations/docent/scripts/`; its format is described in that folder's README. A new kind of
direction is an entry in `DIRECTIONS` of `KitScript.js`.

Data comes from the asset service, `environment-catalog/populations/docent`. The generated
population is never changed here: a review is saved beside it, per docent.

**Nothing here names a characteristic**, except the hair and swatch rules. A new gene, colour layer, material or
movement in the kit appears by itself, with its slider. Only a new kind of hair behaviour,
colour operation or movement rule needs code.

Coordinates in the kit are Blender's: x left, -y front, z up. `KitCharacter` turns the finished figure.
A face carries 52 face shapes; in a team only those that "drop" uses, and those of attention, are kept, which saves most of its memory.

Tests: `node --test test/population_kit.test.js test/population_review.test.js test/population_swatch.test.js test/population_stage.test.js test/population_face.test.js test/population_script.test.js`.
