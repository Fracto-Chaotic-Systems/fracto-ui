# torchroom

A torch room with its docents: design mode on the games "areas" page (root
`game/experiences/torch-room/AREA-PLAN.md`, package 3).

| File                  | What it does                                                                                                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `TorchRoomDesign.jsx` | The page's part: loads the room, the docents of its torch with their reviewed genes, and the movements. Its controls go into the right panel: what is shown, the light besides the fires, a movement, another drop.                                                                              |
| `RoomStage.js`        | The room as a stage for `population/PopulationScene.js` (`room`): model, fires and shadows, nameplates and beams, everybody's place (`room_places`, from the model's own pedestals), the view that takes in the whole floor with the door on the far side (`room_view`), and what of it is seen. |

Seen from outside, the wall on the near side is left out by the shader (`only_far_side`), so the picture has neither its
back nor its joints; the door goes with the wall it is in. Docents drop from 10 m, where the dark is complete, freely all the
way (`long_arrival` in `pedestal/Arrival.js`), a ring at a time. Detail by distance is that of the docents page; the room itself counts as scenery.

The triangle budget is chosen under "display" (remembered as `games/torch_room_detail`; the docents page has its own). The
count under the controls says what is drawn, and what room and docents have overall in full detail. What the torches draw
for their shadows is in neither: by turns it is another number in every picture, and when it was charged to the docents
their detail flickered.

Full screen is that of `../FullScreenDisplay.jsx`: the controls are then in the drawer behind the gear, as on the play page.

A pedestal's beam is there only while nobody stands on it: it goes out as the docent lands, and comes back when the docents
are hidden or a movement takes them off.

Hiding the torches puts their lights out but keeps them in the scene: another number of lights makes the browser build every
shader anew.

Tests: `test/torch_room_stage.test.js`.
