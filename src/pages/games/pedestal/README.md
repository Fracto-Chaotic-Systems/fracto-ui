# pedestal

The torch room pedestal as pages use it. The model itself is the material
`torch-room-pedestal` in the asset library, the same for every torch room and world.

| File          | What it does                                                                                                                                                                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Pedestal.js` | Loads the model once (`load_pedestals`) and makes pedestals of it: `create({ code, hue })` etches the room code into the brass nameplate, draws the plate in to fit it, and gives `light(0..1)`, the torch's light with its shaft, and `detail(level)`, fewer triangles for one further away. |
| `Arrival.js`  | Pure timing of a docent dropping onto its pedestal: the light, and when the movement "drop" (asset service, `populations/docent/movements`) begins. A quiet form for people who asked for less motion.                                                                                        |

`PEDESTAL_HEIGHT` is where feet stand. The names of the model's parts are listed in the asset
service's `scripts/generate_pedestal.py`; change the shape there and run it again.

Tests: `test/pedestal_arrival.test.js`.
