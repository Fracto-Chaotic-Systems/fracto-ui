import { useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCopy,
  faPaste,
  faPlay,
  faRotateLeft,
  faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import styled from "styled-components";
import AppSettings from "../../../AppSettings.jsx";
import AppText from "../../../AppText.jsx";
import {
  KEY_GAMES_HAND_DRAFTS,
  KEY_GAMES_HAND_WORKPLACE,
} from "../../../settings/GamesSettings.jsx";
import { view_of } from "./Workplace.js";
import { useRemembered, useWorkplace } from "./useWorkplace.js";
import { HAND_POSE_TEXT } from "../../../text/GamesText.jsx";
import { PreviewRange } from "../InventoryPreviewControls.jsx";
import {
  InventoryCaption,
  InventoryControls,
  InventoryStatus,
} from "../InventoryStyles.jsx";
import { act_label } from "../population/PopulationActs.js";
import {
  create_movement_library,
  kit_url,
  load_hands,
  load_signs,
  load_population,
  save_hand,
} from "../population/PopulationApi.js";
import { load_kit } from "../population/KitFile.js";
import { hands_of } from "../population/KitHand.js";
import { known_shape } from "../population/KitHandShape.js";
import { body_of } from "../population/KitCharacter.js";
import { full_genome, shape_of } from "../population/KitGenes.js";
import {
  DIGITS,
  DIRECTIONS,
  REST,
  WRIST_LIMITS,
  bends_at_rest,
  limits_of,
  rounded,
  shape_of_known,
  straight_up,
  turned_to,
  until_touch,
} from "./HandPose.js";
import {
  SHAKE_SECONDS,
  add_position,
  motion_at,
  positions_of,
  remove_position,
  seconds_of,
  shake_at,
  with_position,
  with_step,
} from "./HandMotion.js";
import { VIEWS, create_hand_stage } from "./HandStage.js";
import { create_hand_shapes } from "./HandShapes.js";
import { ARM_LIMITS } from "./SigningArm.js";
import { reached_by, resolve_signs } from "./Cascade.js";
import { plain_shapes } from "./SignPose.js";
import { begin, change, redo, settle, undo } from "./History.js";

const SPECIES = "docent";
const GLIDE_MS = 800;
const clock = () => performance.now();
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const PLAIN = ["flat", "spread", "rest"]; // as the signs have them
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,31}$/; // as the asset service has it
/** What one calls a shape, as it is kept: "three fingers" is three_fingers. Letters stay letters. */
const name_for = (words) =>
  words
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^[^a-z]+|_+$/g, "")
    .slice(0, 32);
const MOVING = ["J", "Z"];
const MOST_POSITIONS = 16; // as the asset service has it
const text = (key) => AppText.get(HAND_POSE_TEXT[key]);

const Workspace = styled.div`
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 0.75rem;
  padding: 0.75rem;
`;
const Stage = styled.div`
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;
const Top = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
`;
const Tools = styled.div`
  margin-left: auto;
  flex: none;
  display: flex;
  gap: 3px;
  button {
    width: 2.1rem;
    height: 2rem;
    padding: 0;
    border: 1px solid #aab6b9;
    border-radius: 3px;
    background: #ffffff;
    color: #33505c;
    cursor: pointer;
  }
  button:disabled {
    color: #b9c4c7;
    cursor: default;
  }
`;
const Letters = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  button {
    min-width: 1.9rem;
    padding: 0.3rem 0;
    border: 1px solid #aab6b9;
    border-radius: 3px;
    background: #ffffff;
    cursor: pointer;
  }
  button[data-begun="true"] {
    background: #d6e9df;
    font-weight: bold;
  }
  button[aria-pressed="true"] {
    outline: 3px solid #487f9a;
  }
`;
const Library = styled.div`
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  button {
    padding: 0.3rem 0.5rem;
  }
  form {
    display: flex;
    gap: 3px;
  }
  input {
    width: 10rem;
  }
`;
const Picture = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  border: 1px solid #bdc9cc;
  border-radius: 6px;
  overflow: hidden;
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  button {
    padding: 0.35rem 0.6rem;
    cursor: pointer;
  }
`;

const Tool = ({ icon, label, disabled, on_click }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={on_click}
  >
    <FontAwesomeIcon icon={icon} />
  </button>
);

/** A part of the panel that folds, as on the other pages. */
const Section = ({ title, open, on_toggle, children }) => (
  <details
    open={open}
    onToggle={(event) => on_toggle(event.currentTarget.open)}
  >
    <summary>{title}</summary>
    {open && children}
  </details>
);

/** Docents to look at a shape on: an average one, the smallest and the largest hand, and the oldest. */
function samples({ individuals }) {
  const by = (gene) =>
      [...individuals].sort((a, b) => a.genes[gene] - b.genes[gene]),
    size = by("hand.scale");
  return [
    ["typical", size[size.length >> 1]],
    ["small", size[0]],
    ["large", size.at(-1)],
    ["old", by("age").at(-1)],
  ];
}

/** Shapes that the kit has by name, in angles, from the hand of one docent: they are the same for all. */
function known_shapes(kit, person) {
  const shape = shape_of(kit, full_genome(kit, person.genes), person.id),
    body = body_of(kit, shape.joints),
    { r } = hands_of(kit, body, shape.parts.body);
  return {
    hand: r,
    plain: plain_shapes(r),
    shapes: Object.fromEntries(
      Object.keys(kit.hands.shapes).map((name) => [
        name,
        rounded(shape_of_known(r, known_shape(kit, name, "r"))),
      ]),
    ),
  };
}

/** How the tab is when nobody has worked there yet. */
const PLACE = {
  letter: "A",
  position: 0,
  who: "typical",
  side: "r",
  bones: true,
  touch: true,
  finger: "index",
  taken: null,
  open: { wrist: true },
  view: null,
  scrolled: { panel: 0 },
};
/** What this browser has kept until it is in the project. */
const open_shapes = () =>
  create_hand_shapes({
    drafts: Object.fromEntries(
      Object.entries(AppSettings.get(KEY_GAMES_HAND_DRAFTS) ?? {}).filter(
        ([name]) => NAME.test(name),
      ),
    ),
    load: () => load_hands(SPECIES),
    save: (name, body) => save_hand(SPECIES, name, body),
    keep: (drafts) =>
      AppSettings.on_settings_changed({ [KEY_GAMES_HAND_DRAFTS]: drafts }),
  });

/**
 * The pose editor for hands: letter by letter, made by pulling the fingers and the hand of a docent; some of them move.
 * Every change is saved to the project by itself (HandShapes.js).
 */
export default function PoseHands() {
  const host = useRef(null),
    stage = useRef(null),
    from = useRef(null), // the shape before a drag, or a slider's way
    glide = useRef(null), // the slider that is being moved
    latest = useRef(null);
  const panel = useRef(null),
    last = useRemembered(KEY_GAMES_HAND_WORKPLACE, PLACE); // where one was before the page was loaded
  const [data, set_data] = useState(null),
    [problem, set_problem] = useState(null),
    [store] = useState(open_shapes),
    [{ shapes: drafts, status, clash }, set_kept] = useState(store.state),
    [letter, set_letter] = useState(NAME.test(last.letter) ? last.letter : "A"),
    [history, set_history] = useState(() => begin(drafts[letter] ?? REST)),
    [who, set_who] = useState(last.who),
    [side, set_side] = useState(last.side),
    [bones, set_bones] = useState(last.bones),
    [touch, set_touch] = useState(last.touch),
    [chosen, set_chosen] = useState(null),
    [finger, set_finger] = useState(
      DIGITS.includes(last.finger) ? last.finger : PLACE.finger,
    ),
    [wanted, set_position] = useState(last.position), // of a letter that moves; 0 is where it begins
    [copied, set_copied] = useState(null),
    [fresh, set_fresh] = useState(""), // what a shape to come is called
    [taken, set_taken] = useState(last.taken), // { letter, shape } to be pasted
    [open, set_open] = useState(last.open),
    [view, set_view] = useState(() => view_of(last.view, VIEWS));
  const fold = (name, value) =>
    set_open((current) =>
      !!current[name] === value ? current : { ...current, [name]: value },
    );
  const section = (name) => ({
    title: text(name),
    open: !!open[name],
    on_toggle: (value) => fold(name, value),
  });
  const shape = history.now,
    positions = positions_of(shape),
    position = Math.min(wanted, positions.length - 1),
    here = positions[position];
  useWorkplace(
    KEY_GAMES_HAND_WORKPLACE,
    {
      letter,
      position,
      who,
      side,
      bones,
      touch,
      finger,
      taken,
      open,
      view,
    },
    { ready: !!data, scrolls: { panel }, scrolled: last.scrolled },
  );
  useEffect(() => {
    latest.current = shape;
  }, [shape]);
  useEffect(() => store.listen(set_kept), [store]);

  useEffect(() => {
    let current = true;
    const library = create_movement_library(SPECIES);
    Promise.all([
      load_kit(kit_url(SPECIES)),
      load_population(SPECIES),
      library("raise_hand"),
      load_signs(SPECIES).catch(() => ({ signs: {} })), // in which letters are used
      store.start(),
    ])
      .then(([kit, population, layer, { signs }]) => {
        if (!current) return;
        const people = samples(population),
          known = known_shapes(kit, people[0][1]),
          of_game = known.plain[last.letter] ?? known.shapes[last.letter],
          kept = store.shape(last.letter);
        // back to the hand one was at, if it is still there
        if (kept || of_game || LETTERS.includes(last.letter))
          set_history(
            begin(
              kept ?? (of_game ? { ...REST, fingers: of_game.fingers } : REST),
            ),
          );
        else {
          set_letter("A");
          set_position(0);
          set_history(begin(store.shape("A") ?? REST));
        }
        if (!people.some(([name]) => name === last.who)) set_who(PLACE.who);
        set_data({
          kit,
          layer,
          people,
          signs: resolve_signs(signs),
          ...known,
        });
      })
      .catch((error) => {
        console.error(error);
        if (current) set_problem("failed");
      });
    return () => {
      current = false;
      store.close();
    };
  }, [store, last]);

  const keep = (next) => store.change(letter, next);
  const signed = data
    ? reached_by(data.signs, "shape", letter).map(
        (id) => data.signs[id].meaning,
      )
    : [];
  /**
   * Another shape. `coming`: still on its way, under the pointer. `by`: the slider it comes from; what one slider does in
   * one go is one step to undo.
   */
  const show = (next, { coming = false, by = null } = {}) => {
    const now = clock(),
      goes_on =
        by && glide.current?.by === by && now - glide.current.at < GLIDE_MS;
    glide.current = by ? { by, at: now } : null;
    if (coming) from.current ??= latest.current;
    const was = from.current;
    latest.current = next;
    if (!coming) {
      from.current = null;
      keep(next);
    }
    set_history((current) =>
      coming || goes_on || !was
        ? change(current, next, coming || goes_on)
        : settle({ ...current, now: next }, was),
    );
  };
  const go = (step) => {
    const next = step(history);
    if (next.now === history.now) return;
    set_history(next);
    keep(next.now);
  };

  /** From the picture, or a slider: the fingers are those of the whole letter, the wrist that of the position one sees. */
  const show_here = (
    { fingers = latest.current.fingers, wrist = here.wrist, arm = here.arm },
    how,
  ) =>
    show(
      with_position({ ...latest.current, fingers }, position, { wrist, arm }),
      how,
    );
  const heard = useRef({});
  useEffect(() => {
    heard.current = { show_here };
  });
  const known = useMemo(() => Object.values(data?.shapes ?? {}), [data]);
  useEffect(() => {
    if (!data) return undefined;
    try {
      stage.current = create_hand_stage(host.current, {
        kit: data.kit,
        file_url: kit_url(SPECIES),
        layer: data.layer,
        label: text("view"),
        view: view_of(last.view, VIEWS),
        on_view: set_view,
        known,
        on_shape: (next, when) =>
          heard.current.show_here(next, { coming: when === "during" }),
        on_choose: (what) => {
          set_chosen(what);
          if (DIGITS.includes(what?.finger)) set_finger(what.finger);
          // what is chosen on the hand is there to be set
          if (what) fold(what.finger === "wrist" ? "wrist" : "finger", true);
        },
        on_failed: (what) => what === "webgl" && set_problem("failed"),
      });
    } catch (error) {
      console.error(error);
      queueMicrotask(() => set_problem("failed"));
      return undefined;
    }
    return () => {
      stage.current.dispose();
      stage.current = null;
    };
  }, [data, known, last]);
  useEffect(() => {
    if (data)
      stage.current?.set_person(
        data.people.find(([name]) => name === who)[1],
        side,
      );
  }, [data, who, side]);
  useEffect(() => {
    const now = positions_of(shape)[position];
    stage.current?.set_shape(
      { ...shape, wrist: now.wrist, arm: now.arm },
      shape,
    );
  }, [data, shape, position]);
  useEffect(() => {
    stage.current?.choose(chosen);
  }, [data, chosen]);
  useEffect(() => {
    stage.current?.set_options({ bones, touch });
  }, [data, bones, touch]);

  const settle_clash = (own) => {
    store.settle(letter, own);
    if (own) return;
    from.current = null;
    set_history(change(history, store.shape(letter) ?? first_of(letter)));
  };
  /** What a shape is as long as nobody has changed it here: one of the game keeps the form it has there. */
  const first_of = (name) => {
    const known_one = data?.plain[name] ?? data?.shapes[name];
    return known_one ? { ...REST, fingers: known_one.fingers } : REST;
  };
  const go_to = (next, shape_now = drafts[next] ?? first_of(next)) => {
    from.current = null;
    set_letter(next);
    set_position(0);
    set_history(begin(shape_now));
  };
  // the library beside the alphabet: plain hands, those of the game, and what was made here
  const others = [
    ...new Set([
      ...PLAIN,
      ...Object.keys(data?.shapes ?? {}),
      ...Object.keys(drafts).filter((name) => !LETTERS.includes(name)),
      ...(LETTERS.includes(letter) ? [] : [letter]),
    ]),
  ];
  const of_game = PLAIN.includes(letter) || !!data?.shapes[letter];
  const add = (event) => {
    event.preventDefault();
    const name = name_for(fresh);
    if (!name) return;
    set_fresh("");
    if (others.includes(name)) return go_to(name);
    // it begins as the hand that one sees
    const { fingers } = shape;
    go_to(name, { ...REST, fingers });
    store.change(name, { ...REST, fingers });
  };
  /** Out of the library; one of the game is then again as it was there. */
  const take_out = () => {
    store.change(letter, REST);
    if (of_game) go_to(letter, first_of(letter));
    else go_to("A", drafts.A ?? REST);
  };
  /** The hand of another letter, as it stands; whether this one moves, and how, stays its own. */
  const paste = () => {
    const { fingers, wrist, arm } = taken.shape;
    from.current = null;
    show({ ...shape, fingers, wrist, arm });
    set_position(0);
  };
  const play = () =>
    stage.current?.play((t) => motion_at(shape, t), seconds_of(shape));
  // twice the same letter: a moving one is made twice, a still one is shaken
  const play_double = () => {
    const long = seconds_of(shape);
    if (long)
      stage.current?.play(
        (t) => motion_at(shape, t < long + 0.25 ? t : t - long - 0.25),
        2 * long + 0.25,
      );
    else stage.current?.play((t) => shake_at(shape, t), SHAKE_SECONDS);
  };
  const keys = (event) => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    go(key === "y" || event.shiftKey ? redo : undo);
  };
  const copy = () =>
    navigator.clipboard.writeText(JSON.stringify(drafts, null, 1)).then(
      () => set_copied("copied"),
      () => set_copied("copy_failed"),
    );

  // -- sliders: a finger's angles as one says them, from the straight finger
  const slide = (joint, angle, value) => {
    const next = turned_to(
      data.hand,
      finger,
      shape.fingers[finger],
      joint,
      angle,
      value,
    );
    const angles = touch
      ? until_touch(data.hand, finger, shape.fingers, next)
      : next;
    show(
      { ...shape, fingers: { ...shape.fingers, [finger]: angles } },
      { by: `${finger} ${joint} ${angle}` },
    );
  };
  const slider = (key, joint, angle) => {
    const [least, most] = limits_of(data.hand, finger, joint, known)[angle],
      straight = angle ? 0 : bends_at_rest(data.hand, finger)[joint];
    return (
      <PreviewRange
        key={key}
        label={text(key)}
        value={Math.round(shape.fingers[finger][joint][angle] + straight)}
        min={Math.round(least + straight)}
        max={Math.round(most + straight)}
        step={1}
        suffix="°"
        on_change={(value) => slide(joint, angle, value - straight)}
      />
    );
  };
  const thumb = finger === "thumb";
  return (
    <Workspace onKeyDown={keys}>
      <Stage>
        <Top>
          <Letters role="group" aria-label={text("letter")}>
            {LETTERS.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === letter}
                data-begun={!!drafts[name]}
                onClick={() => go_to(name)}
              >
                {name}
              </button>
            ))}
            <Library>
              {others.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === letter}
                  data-begun={!!drafts[name]}
                  title={text(
                    drafts[name] ? "shape_made_here" : "shape_of_game",
                  )}
                  onClick={() => go_to(name)}
                >
                  {act_label(name)}
                </button>
              ))}
              <form onSubmit={add}>
                <input
                  value={fresh}
                  maxLength={32}
                  placeholder={text("new_shape")}
                  aria-label={text("new_shape")}
                  onChange={(event) => set_fresh(event.target.value)}
                />
                <button type="submit" disabled={!data || !name_for(fresh)}>
                  {text("add_shape")}
                </button>
              </form>
            </Library>
          </Letters>
          <Tools role="toolbar" aria-label={text("tools")}>
            <Tool
              icon={faCopy}
              label={text("copy_letter").replace("{letter}", letter)}
              on_click={() => set_taken({ letter, shape })}
            />
            <Tool
              icon={faPaste}
              label={
                taken
                  ? text("paste_letter")
                      .replace("{from}", taken.letter)
                      .replace("{letter}", letter)
                  : text("paste_none")
              }
              disabled={!data || !taken || taken.letter === letter}
              on_click={paste}
            />
            <Tool
              icon={faRotateLeft}
              label={text("undo")}
              disabled={!history.past.length}
              on_click={() => go(undo)}
            />
            <Tool
              icon={faRotateRight}
              label={text("redo")}
              disabled={!history.next.length}
              on_click={() => go(redo)}
            />
            <Tool
              icon={faPlay}
              label={text(positions.length < 2 ? "play_none" : "play")}
              disabled={positions.length < 2}
              on_click={play}
            />
          </Tools>
        </Top>
        <Picture>
          <div ref={host} style={{ position: "absolute", inset: 0 }} />
          {(problem || !data) && (
            <InventoryStatus role="status">
              {text(problem ?? "loading")}
            </InventoryStatus>
          )}
        </Picture>
        <Row>
          <span>{text("look")}</span>
          {Object.keys(VIEWS).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => stage.current?.look(view)}
            >
              {text(`look_${view}`)}
            </button>
          ))}
        </Row>
        <InventoryCaption>
          {MOVING.includes(letter) &&
            positions.length < 2 &&
            `${text("moves")} `}
          {text("help")}
        </InventoryCaption>
        {signed.length > 0 && (
          <InventoryCaption>
            {text("in_signs").replace("{signs}", signed.join("; "))}
          </InventoryCaption>
        )}
      </Stage>
      <InventoryControls ref={panel}>
        {data && (
          <>
            <label>
              {text("begin")}
              <select
                value=""
                onChange={(event) =>
                  show({
                    ...shape,
                    fingers: (event.target.value === "rest"
                      ? REST
                      : data.shapes[event.target.value]
                    ).fingers,
                  })
                }
              >
                <option value="" disabled>
                  …
                </option>
                <option value="rest">{text("begin_rest")}</option>
                {Object.keys(data.shapes).map((name) => (
                  <option key={name} value={name}>
                    {act_label(name)}
                  </option>
                ))}
              </select>
            </label>
            <Section {...section("general")}>
              <label>
                {text("docent")}
                <select
                  value={who}
                  onChange={(event) => set_who(event.target.value)}
                >
                  {data.people.map(([name, { id }]) => (
                    <option key={name} value={name}>
                      {text(`docent_${name}`).replace("{code}", id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {text("side")}
                <select
                  value={side}
                  onChange={(event) => set_side(event.target.value)}
                >
                  <option value="r">{text("side_r")}</option>
                  <option value="l">{text("side_l")}</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={bones}
                  onChange={(event) => set_bones(event.target.checked)}
                />
                {text("bones")}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={touch}
                  onChange={(event) => set_touch(event.target.checked)}
                />
                {text("touch")}
              </label>
            </Section>
            <Section {...section("wrist")}>
              <Row role="group" aria-label={text("direction")}>
                {Object.entries(DIRECTIONS).map(([name, way]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => show_here(way)}
                  >
                    {text(`direction_${name}`)}
                  </button>
                ))}
              </Row>
              {["bend", "aside", "turn"].map((name, i) => (
                <PreviewRange
                  key={name}
                  label={text(`wrist_${name}`)}
                  value={Math.round(here.wrist[i])}
                  min={WRIST_LIMITS[i][0]}
                  max={WRIST_LIMITS[i][1]}
                  step={1}
                  suffix="°"
                  on_change={(value) =>
                    show_here(
                      {
                        wrist: here.wrist.map((x, k) => (k === i ? value : x)),
                      },
                      { by: `${name} ${position}` },
                    )
                  }
                />
              ))}
              {["out", "up", "ahead"].map((name, i) => (
                <PreviewRange
                  key={name}
                  label={text(`arm_${name}`)}
                  value={Math.round(here.arm[i])}
                  min={ARM_LIMITS[i][0]}
                  max={ARM_LIMITS[i][1]}
                  step={1}
                  suffix=" cm"
                  on_change={(value) =>
                    show_here(
                      {
                        arm: here.arm.map((x, k) => (k === i ? value : x)),
                      },
                      { by: `${name} ${position}` },
                    )
                  }
                />
              ))}
            </Section>
            <Section {...section("finger")}>
              <label>
                {text("finger")}
                <select
                  value={finger}
                  onChange={(event) => {
                    set_finger(event.target.value);
                    set_chosen(null);
                  }}
                >
                  {DIGITS.map((name) => (
                    <option key={name} value={name}>
                      {text(`digit_${name}`)}
                    </option>
                  ))}
                </select>
              </label>
              {slider("joint_1", 0, 0)}
              {slider("aside_1", 0, 1)}
              {slider("joint_2", 1, 0)}
              {thumb && slider("aside_2", 1, 1)}
              {slider("joint_3", 2, 0)}
              {thumb && slider("aside_3", 2, 1)}
              <PreviewRange
                label={text("roll_1")}
                value={Math.round(shape.fingers[finger][0][2])}
                min={thumb ? -60 : -30}
                max={thumb ? 60 : 30}
                step={1}
                suffix="°"
                on_change={(value) => slide(0, 2, value)}
              />
              <Row>
                <button
                  type="button"
                  onClick={() =>
                    show({
                      ...shape,
                      fingers: {
                        ...shape.fingers,
                        [finger]: REST.fingers[finger],
                      },
                    })
                  }
                >
                  {text("reset_finger")}
                </button>
                <button
                  type="button"
                  disabled={thumb}
                  onClick={() =>
                    show({
                      ...shape,
                      fingers: {
                        ...shape.fingers,
                        [finger]: straight_up(data.hand, finger),
                      },
                    })
                  }
                >
                  {text("straight_up")}
                </button>
                <button type="button" onClick={() => show(REST)}>
                  {text("reset_hand")}
                </button>
              </Row>
            </Section>
            <Section {...section("motion")}>
              <Row role="group" aria-label={text("position")}>
                {positions.map(({ at }, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={i === position}
                    style={i === position ? { fontWeight: "bold" } : undefined}
                    title={`${at.toFixed(2)} s`}
                    onClick={() => set_position(i)}
                  >
                    {i || text("position_first")}
                  </button>
                ))}
              </Row>
              <Row>
                <button
                  type="button"
                  disabled={positions.length > MOST_POSITIONS}
                  onClick={() => {
                    show(add_position(shape, position));
                    set_position(position + 1);
                  }}
                >
                  {text("position_add")}
                </button>
                <button
                  type="button"
                  disabled={!position}
                  onClick={() => {
                    show(remove_position(shape, position));
                    set_position(position - 1);
                  }}
                >
                  {text("position_remove")}
                </button>
              </Row>
              {position > 0 && (
                <>
                  <PreviewRange
                    label={text("position_step")}
                    value={
                      Math.round((here.at - positions[position - 1].at) * 100) /
                      100
                    }
                    min={0.05}
                    max={1}
                    step={0.01}
                    suffix=" s"
                    on_change={(value) =>
                      show(with_step(shape, position, value), {
                        by: `step ${position}`,
                      })
                    }
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={here.stop || position === positions.length - 1}
                      disabled={position === positions.length - 1}
                      onChange={(event) =>
                        show(
                          with_position(shape, position, {
                            stop: event.target.checked,
                          }),
                        )
                      }
                    />
                    {text("position_stop")}
                  </label>
                </>
              )}
              <button type="button" onClick={play_double}>
                {text("play_double")}
              </button>
            </Section>
            <InventoryCaption role="status">
              {text("drafted").replace(
                "{count}",
                LETTERS.filter((name) => drafts[name]).length,
              )}
              {". "}
              {(copied || !clash.length) && text(copied ?? status)}
            </InventoryCaption>
            {clash.map((name) => (
              <div key={name} role="alert">
                {text("clash").replace("{letter}", name)}
                {name === letter && (
                  <Row>
                    <button type="button" onClick={() => settle_clash(true)}>
                      {text("clash_mine")}
                    </button>
                    <button type="button" onClick={() => settle_clash(false)}>
                      {text("clash_theirs")}
                    </button>
                  </Row>
                )}
              </div>
            ))}
            {!LETTERS.includes(letter) && !!drafts[letter] && (
              <button
                type="button"
                disabled={!of_game && signed.length > 0}
                title={
                  !of_game && signed.length > 0 ? text("shape_in_use") : ""
                }
                onClick={take_out}
              >
                {text(of_game ? "shape_as_in_game" : "remove_shape")}
              </button>
            )}
            <button type="button" onClick={copy}>
              {text("copy")}
            </button>
          </>
        )}
      </InventoryControls>
    </Workspace>
  );
}
