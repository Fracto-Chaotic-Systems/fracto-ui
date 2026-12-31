# pedestal

The torch room pedestal as pages use it. The model itself is the material
`torch-room-pedestal` in the asset library, the same for every torch room and world.

| File          | What it does                                                                                                                                                                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Pedestal.js` | Loads the model once (`load_pedestals`) and makes pedestals of it: `create({ code, hue })` etches the room code into the brass nameplate, draws the plate in to fit it, and gives `light(0..1)`, the torch's light with its shaft, and `detail(level)`, fewer triangles for one further away. |
| `Arrival.js`  | Pure timing of a docent dropping onto its pedestal: the light, and when the movement "drop" (asset service, `populations/docent/movements`) begins. A quiet form for people who asked for less motion.                                                                                        |

`PedestalLight.js` (`light_pedestals(model)`) gives the pedestals of a loaded torch room their light: a beam over each,
and what it spreads on stone and carpet (`SPILL`), worked out once for every point of the geometry, because up to 33 real
lights would take most of the time of a picture.

`PedestalBeam.js` is the one definition of the beam (`BEAM`): parallel as a laser, extremely dim, as wide as the white of
the deck, with the steel pattern of the deck as dark shapes rising through it. The pattern is read from the pedestal's own
model, so it follows every change of that. No geometry but a cylinder: a small 3D table, one for all pedestals, says how much light lies on any
line of sight through the pattern, and the shader looks it up at both ends of the line.

`letter_nameplates(model)` etches the codes into the blank plates of a loaded torch room. The white parts always glow a
little; how much is in the model, and `light` comes on top of it.

`PEDESTAL_HEIGHT` is where feet stand. The names of the model's parts are listed in the asset
service's `scripts/generate_pedestal.py`; change the shape there and run it again.

Tests: `test/pedestal_arrival.test.js`, `test/pedestal_light.test.js`.
