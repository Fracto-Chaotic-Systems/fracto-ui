# pose

Shaping poses by hand, on the rig laid over the model (root `docs/pose-editor-plan.md`, ADR-0041). So far: shapes of a docent's hand,
for the letters of fingerspelling. Page "expressions", tab "hands".

| File            | What it does                                                                                                                                                                                                                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PoseHands.jsx` | The page's tab: letters, sliders, undo, views, docents.                                                                                                                                                                                                                                                         |
| `HandStage.js`  | The picture: a docent of the game with its hand up, the bones over it, and the pointer. It keeps no shape of its own; it is told one and says what a pull makes of it.                                                                                                                                          |
| `HandPose.js`   | Pure numbers: a shape as angles (`bend`, `aside`, `roll` of each joint, from the hand at rest), limits, `reach` (a point is pulled to a line of sight), touch, and how a shape goes into a docent's pose.                                                                                                       |
| `HandShapes.js` | Keeps and saves: every change at once in the browser (`games/hand_drafts`), a moment later in the project (asset server, `populations/docent/poses/hands.json`), then the browser forgets it. Tries again without the service; asks when another window has saved the same letter. A hand at rest is no letter. |
| `History.js`    | Undo and redo.                                                                                                                                                                                                                                                                                                  |

- All docents have the same hand (ADR-0037), so a shape is right on all of them, and mirrored for the left hand.
- Of a finger the end joint goes along with the middle one when the tip is pulled; by ring or slider each is turned alone.
- Touch: fingers are rounded rods, of the first bone only the outer half; of the palm only the end of a finger is kept out. For the thumb the palm is a surface it cannot be behind. What is in each other already may come out.
- What is pulled goes to the pointer if there is room for it there, whatever lies on the way (`pull_to`): so the thumb slips in under the fingers for M, N and T. If not, other depths on the same line of sight are tried, then it goes as far as it can (`slide_to`).
- A fingertip that is let go within about 2.5 mm of something comes to lie on it (`lie_on`).
- What stands between the viewer and the hand, such as the docent's head from the thumb side, is cut away.
- A setting is kept only up to its `max_persist_length` (usually 1000 characters, and nothing says so when it is more). The drafts have a limit of their own; a test sees to it that the alphabet fits.

Tests: `test/hand_pose.test.js`.
