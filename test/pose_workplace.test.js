import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { remembered, view_of } from "../src/pages/games/pose/Workplace.js";
import { BLANK_POSE } from "../src/pages/games/pose/SignPose.js";

const USUAL = {
  id: null,
  position: 0,
  alike: false,
  open: { about: true },
  closed: [],
  taken: null,
};

test("what was kept comes back; what is not known, or of another kind, does not", () => {
  const kept = {
    id: "attend",
    position: 2,
    alike: true,
    open: { hand: true },
    closed: ["talk"],
    taken: { name: "“I”", position: {} },
  };
  assert.deepEqual(remembered(kept, USUAL), kept);
  for (const nothing of [undefined, null, {}])
    assert.deepEqual(remembered(nothing, USUAL), USUAL);
  assert.deepEqual(
    remembered(
      { id: 7, position: "2", alike: null, open: [], closed: {}, more: 1 },
      USUAL,
    ),
    USUAL,
  );
});

test("a view comes back as it was turned by hand, or as the button that was pressed", () => {
  const views = { reader: [0, 0, 1], side: [1, 0, 0] };
  const turned = { look: "side", at: [1, 2, 3], to: [0, 1, 0] };
  assert.deepEqual(view_of(turned, views), turned);
  assert.deepEqual(view_of({ look: "side" }, views), { look: "side" });
  assert.deepEqual(view_of({ ...turned, at: [1, null, 3] }, views), {
    look: "side",
  });
  for (const wrong of [null, {}, { look: "behind" }, { look: "toString" }])
    assert.equal(view_of(wrong, views), null);
});

test("a place with a copied moment of both hands fits into what the browser keeps", () => {
  const settings = readFileSync(
      new URL("../src/settings/GamesSettings.jsx", import.meta.url),
      "utf8",
    ),
    [, most] =
      /\[KEY_GAMES_SIGN_WORKPLACE\]: \{[\s\S]*?max_persist_length: (\d+)/.exec(
        settings,
      );
  const [position] = BLANK_POSE.positions,
    place = {
      taken: {
        name: "x".repeat(100),
        position: { ...position, l: position.r },
      },
    };
  assert.ok(JSON.stringify(place).length * 4 < Number(most));
});
