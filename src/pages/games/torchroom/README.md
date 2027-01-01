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

## Walking through

The switch "walk through" (under "display") lets the player drop onto the disk as docents drop onto their pedestals, 10 m in the torch's
light, facing the door, and then walk: on the carpet and nowhere else.

- `RoomWalk.js`: pure numbers. The carpet is that of `torch_room_floor` in the SDK, so a change of the layouts needs no change here. Along an edge
  one slides. Levels change one riser at a time: on the west aisle, and beside the way to the door, to which the carpet of every tier comes
  down by a step or by stairs (ADR-0042). In torch rooms 1, 3 and 7 docents stand on the west aisle, and nobody gets past them.
- The eyes are as high as those of the room's docents, on average (about 1.15 m); who stands on a pedestal is 0.10 m higher.
- **Arrows lead through the room**, as on the pictures of a map, by clicks and touches alone. On trial: if it proves itself, the on-screen controller goes; until then
  a switch, off at first, shows it.
  - `RoomPaths.js`: the middle of the carpet as a net of stops, about 1.5 m apart, made from the layout: disk, sides of the basin, the way to the door, the west aisle, every
    tier's path, which runs all the way round and across the way to the door. No way leads past a docent that stands on the aisle.
  - `RoomGuide.js`: which arrows there are, and the walk. Arrows ahead lie on the carpet at the stops that are in reach. Turnings float, and only at a crossing, where an
    aisle meets the path of a tier: when the player stands at it or at the stop before it, or is less than 3.4 m from it on the way. So rooms of one layer have none. The sign
    for going back is shown only where there is no other arrow: at a dead end, or when one looks at a wall.
    An arrow chosen on the way changes the way and keeps the speed.
  - `RoomArrows.js`: draws them, always facing the player but for those on the carpet, and finds the one under a pointer or a finger (38 pixels about it count).
  - **A docent pointed at is outlined, a docent clicked or touched is visited**, from anywhere and also on the way: by the shortest way (`RoomRoute.js`; over the basin straight), to the
    place where its own hop from the pedestal would end (`place_before`, 0.975 m from it towards the centre), and there one looks it in the eyes. On the way the docent is in the middle of the view, whichever way one walks (dragging changes nothing then), corners are
    rounded, and one comes to rest softly over the last 0.9 m or so. It alone stays outlined and there are no arrows; on arrival its outline goes out.
  - **Then the two are in conversation** (`met()`): a warm spotlight comes on over the docent (`population/DocentSpot.js`), nobody else can be chosen, and nothing floats. Turned aside, the view goes down a little to the arrows on the carpet, and up again to the docent. It ends when the
    player looks aside and takes an arrow on the carpet, walks off with the keys, or with `part()`, for the end of a conversation, which nothing calls yet. Then the light fades; after
    `part()` arrows lead on from there, on the path of a tier to either side, on the basin back. Arrows come before docents where they cover one another.
  - Dragging looks round, also on the way; then the view comes back by itself. Walking with the keys leaves the ways; the next arrow leads back to them.
- `RoomWalkInput.js`: the game's on-screen controller (`../controllers/`), keys, and dragging the picture. The left stick walks and turns, so that one hand, or a mouse, is enough. Dead zone and sensitivity are as set for the game;
  assignments made for flying are not used, nor is the quarter strength of the sticks.
- `PopulationScene.walk` sees with the walker's eyes; leaving it gives back the view from outside.
- Who asks the system for less movement stands on the disk at once.
- **No text here may say that the player is a docent:** that stays hidden at first (I-0020).

Tests: `test/torch_room_stage.test.js`, `test/torch_room_walk.test.js`, `test/torch_room_guide.test.js`.
