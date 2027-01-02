import { useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCopy,
  faFileCirclePlus,
  faPaste,
  faPlay,
  faPlus,
  faRepeat,
  faRotateLeft,
  faRotateRight,
  faStop,
} from "@fortawesome/free-solid-svg-icons";
import styled from "styled-components";
import AppSettings from "../../../AppSettings.jsx";
import AppText from "../../../AppText.jsx";
import {
  KEY_GAMES_SIGN_DRAFTS,
  KEY_GAMES_SIGN_WORKPLACE,
} from "../../../settings/GamesSettings.jsx";
import { HAND_POSE_TEXT, SIGNS_TEXT } from "../../../text/GamesText.jsx";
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
  list_movements,
  load_expressions,
  load_hands,
  load_open_signs,
  load_population,
  load_signs,
  save_sign,
} from "../population/PopulationApi.js";
import { load_kit } from "../population/KitFile.js";
import {
  held_back,
  kept_sign,
  list_changes,
  made_of,
  reached_by,
  resolve_signs,
  without_change,
} from "./Cascade.js";
import { begin, change, redo, settle, undo } from "./History.js";
import {
  ORIGINS,
  STATES,
  WEIGHTS,
  blank_sign,
  create_vocabulary,
  groups_of,
  sign_id,
  sorted_signs,
} from "./Signs.js";
import {
  BLANK_POSE,
  LEFT,
  SPOTS,
  WAYS,
  add_sign_position,
  paste_sign_position,
  everywhere,
  remove_sign_position,
  ways_of,
  with_body,
  with_hand,
  with_left,
  with_movement,
  with_turned,
  with_sign_step,
  wrist_for,
} from "./SignPose.js";
import { all_shapes, beneath_sign } from "./SignMovement.js";
import { JOINTS, is_arm } from "./ArmRig.js";
import { DIGITS } from "./HandPose.js";
import {
  SIGN_ARM,
  SIGN_ELBOW,
  SIGN_HEAD,
  SIGN_SHOULDER,
  SIGN_TRUNK,
  SIGN_WRIST,
} from "./SignLimits.js";
import { SIGN_VIEWS, create_sign_stage } from "./SignStage.js";
import { view_of } from "./Workplace.js";
import { useRemembered, useWorkplace } from "./useWorkplace.js";

const SPECIES = "docent";
const GLIDE_MS = 800;
const CHANGED = "changed"; // no state of a sign, but what was judged and then changed under it
const is_judged = (state) => state === "judged" || state === "checked";
const MOST_POSITIONS = 16; // as the asset service has it
const moment_name = (i) =>
  i
    ? text("moment_number").replace("{number}", i)
    : `“${hand_text("position_first")}”`;
const PLAIN = ["flat", "spread", "rest"];
const clock = () => performance.now();
const text = (key) => AppText.get(SIGNS_TEXT[key]);
const hand_text = (key) => AppText.get(HAND_POSE_TEXT[key]);

const Workspace = styled.div`
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(180px, 250px) minmax(0, 1fr) 310px;
  gap: 0.75rem;
  padding: 0.75rem;
`;
const Vocabulary = styled.nav`
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  font-size: 0.9rem;
  input[type="search"],
  select,
  form input {
    width: 100%;
    box-sizing: border-box;
    padding: 0.3rem;
  }
  form {
    display: flex;
    gap: 4px;
  }
`;
const Entries = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  border: 1px solid #bdc9cc;
  border-radius: 4px;
  padding: 0.3rem;
  background: #ffffff;
  details {
    margin-left: 0.5rem;
  }
  > details {
    margin-left: 0;
  }
  summary {
    cursor: pointer;
    padding: 0.15rem 0;
    color: #33505c;
  }
  summary small {
    color: #7b8c91;
  }
`;
const Entry = styled.button`
  all: unset;
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 0.18rem 0.4rem 0.18rem 1rem;
  border-radius: 3px;
  cursor: pointer;
  color: ${({ $made }) => ($made ? "inherit" : "#7b8c91")};
  font-style: ${({ $made }) => ($made ? "normal" : "italic")};
  font-weight: ${({ $weighty }) => ($weighty ? "bold" : "normal")};
  &:hover {
    background: #eef3f4;
  }
  &:focus-visible {
    outline: 2px solid #427e8a;
  }
  &[aria-current="true"] {
    background: #d6e9df;
  }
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
  align-items: center;
  gap: 0.75rem;
  h3 {
    margin: 0;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
const Tools = styled.div`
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
  button[aria-pressed="true"] {
    background: #d6e9df;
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
  button[aria-pressed="true"] {
    font-weight: bold;
    outline: 2px solid #487f9a;
  }
`;

const Tool = ({ icon, label, on_click, ...others }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={on_click}
    {...others}
  >
    <FontAwesomeIcon icon={icon} />
  </button>
);
const Section = ({ title, open, on_toggle, children }) => (
  <details
    open={open}
    onToggle={(event) => on_toggle(event.currentTarget.open)}
  >
    <summary>{title}</summary>
    {open && children}
  </details>
);
/** A text that is taken over when one leaves it, so that not every letter is a change. */
function Words({ label, value, rows, list, on_change }) {
  const [now, set_now] = useState(value),
    [was, set_was] = useState(value);
  if (was !== value) {
    set_was(value);
    set_now(value);
  }
  const Kind = rows ? "textarea" : "input";
  return (
    <label>
      {label}
      <Kind
        value={now}
        rows={rows}
        list={list}
        style={{ width: "100%", boxSizing: "border-box", font: "inherit" }}
        onChange={(event) => set_now(event.target.value)}
        onBlur={() => now !== value && on_change(now)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !rows) event.currentTarget.blur();
        }}
      />
    </label>
  );
}
const Choice = ({ label, value, values, name, on_change, disabled }) => (
  <label>
    {label}
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => on_change(event.target.value)}
    >
      {values.map((each) => (
        <option key={each} value={each}>
          {name(each)}
        </option>
      ))}
    </select>
  </label>
);

/** Three numbers that belong together, a slider for each. `by`: what they are of, so that one slider's way is one step. */
const Triple = ({ name, value, limits, suffix, labels, by, on_change }) =>
  value.map((x, i) => (
    <PreviewRange
      key={`${name} ${i}`}
      label={labels[i]}
      value={Math.round(x)}
      min={limits[i][0]}
      max={limits[i][1]}
      step={1}
      suffix={suffix}
      on_change={(to) =>
        on_change(
          value.map((v, k) => (k === i ? to : v)),
          { by: `${name} ${i} ${by}` },
        )
      }
    />
  ));

/** An average docent, a small, a large and an old one. */
function samples({ individuals }) {
  const by = (gene) =>
      [...individuals].sort((a, b) => a.genes[gene] - b.genes[gene]),
    size = by("stature");
  return [
    ["typical", size[size.length >> 1]],
    ["small", size[0]],
    ["large", size.at(-1)],
    ["old", by("age").at(-1)],
  ];
}
const open_vocabulary = () =>
  create_vocabulary({
    drafts: AppSettings.get(KEY_GAMES_SIGN_DRAFTS) ?? {},
    load: () => load_signs(SPECIES).then(({ signs }) => ({ shapes: signs })),
    save: (id, body) => save_sign(SPECIES, id, body),
    keep: (drafts) =>
      AppSettings.on_settings_changed({ [KEY_GAMES_SIGN_DRAFTS]: drafts }),
  });

/** How the tab is when nobody has worked there yet. */
const PLACE = {
  id: null, // the entry
  position: 0,
  who: "typical",
  side: "r",
  alike: false,
  taken: null,
  joint: "wrist", // "": none
  handles: true,
  filter: { search: "", weight: "", state: "" },
  manner: "",
  open: { about: true, hand: true },
  closed: [], // groups of the vocabulary
  view: null,
  scrolled: { list: 0, panel: 0 },
};
function Group({ group, open, on_toggle, children }) {
  return (
    <details
      open={open}
      onToggle={(event) => on_toggle(event.currentTarget.open)}
    >
      <summary>
        {group.name} <small>{group.count}</small>
      </summary>
      {children}
    </details>
  );
}

/**
 * The vocabulary of the docents' signs (root ADR-0043): its entries, sorted and searched, and the sign of one of them on a docent
 * seen from the hips up, to be made by pulling its hands. Every change is saved to the project by itself (Drafts.js).
 */
export default function PoseSigns() {
  const host = useRef(null),
    stage = useRef(null),
    from = useRef(null), // the sign before a drag
    glide = useRef(null), // the slider that is being moved
    latest = useRef(null);
  const list = useRef(null),
    panel = useRef(null),
    last = useRemembered(KEY_GAMES_SIGN_WORKPLACE, PLACE); // where one was before the page was loaded
  const [data, set_data] = useState(null),
    [problem, set_problem] = useState(null),
    [store] = useState(open_vocabulary),
    [{ shapes: kept, status, clash }, set_kept] = useState(store.state),
    signs = useMemo(() => resolve_signs(kept), [kept]), // variants with all that they take from others
    [id, set_id] = useState(null),
    [history, set_history] = useState(() => begin(null)),
    [wanted, set_position] = useState(last.position),
    [who, set_who] = useState(last.who),
    [side, set_side] = useState(last.side),
    [alike, set_alike] = useState(last.alike), // what is changed at one position is changed at all
    [taken, set_taken] = useState(last.taken), // { name, position }: a moment to be pasted, here or in another sign
    [joint, set_joint] = useState(
      JOINTS.includes(last.joint) ? last.joint : null,
    ), // of the rig, whose circles are shown; null: none
    [handles, set_handles] = useState(last.handles),
    [playing, set_playing] = useState(false),
    [again, set_again] = useState(false),
    [filter, set_filter] = useState({ ...PLACE.filter, ...last.filter }),
    [fresh, set_fresh] = useState(""), // the meaning of an entry to come
    [beneath, set_beneath] = useState({}), // what the sign is laid over, ready to play, and `of` what it is
    [manner, set_manner] = useState(last.manner), // to try how the sign is said so; it is no part of the sign
    [changed, set_changed] = useState({}), // signs that were judged, by id, and what they are made of that has changed since
    [asked, set_asked] = useState(null), // whether its variants go along: { were, kept, share: true | false | null }
    [leaving, set_leaving] = useState(false), // asked whether it is to go
    [open, set_open] = useState(last.open),
    [closed, set_closed] = useState(last.closed),
    [view, set_view] = useState(() => view_of(last.view, SIGN_VIEWS));
  const sign = history.now,
    pose = sign?.pose ?? null,
    position = pose?.positions.length
      ? Math.min(wanted, pose.positions.length - 1)
      : 0,
    here = pose?.positions[position];
  useWorkplace(
    KEY_GAMES_SIGN_WORKPLACE,
    {
      id,
      position,
      who,
      side,
      alike,
      taken,
      joint: joint ?? "",
      handles,
      filter,
      manner,
      open,
      closed,
      view,
    },
    { ready: !!data, scrolls: { list, panel }, scrolled: last.scrolled },
  );
  /** An entry, whole, on its way to the project: of a variant only what is different goes there. */
  const save = (name, next) => {
    store.change(name, kept_sign(next, resolve_signs(store.state().shapes)));
    if (asked?.share === false) hold(next.pose, asked.were);
  };
  const hold = (base, were) => {
    for (const [name, entry] of Object.entries(
      held_back(store.state().shapes, were, base),
    ))
      store.change(name, entry);
  };
  /** As one works on it: what was judged and has changed since is a draft again. */
  const as_it_counts = (name, each) =>
    each && changed[name] && is_judged(each.state)
      ? { ...each, state: "draft" }
      : each;
  const whole = (name) =>
    as_it_counts(name, resolve_signs(store.state().shapes)[name]);
  const fold = (name, value) =>
    set_open((current) =>
      !!current[name] === value ? current : { ...current, [name]: value },
    );
  const section = (name) => ({
    title: text(`section_${name}`),
    open: !!open[name],
    on_toggle: (value) => fold(name, value),
  });
  useEffect(() => {
    latest.current = sign;
  }, [sign]);
  useEffect(() => store.listen(set_kept), [store]);
  // a saved change may reach signs that were judged
  useEffect(() => {
    if (!data || status !== "saved") return undefined;
    let current = true;
    load_open_signs(SPECIES).then(
      ({ open: still }) =>
        current &&
        set_changed(
          Object.fromEntries(
            still
              .filter(({ why }) => why === "changed")
              .map(({ id: name, parts: some }) => [name, some]),
          ),
        ),
      (error) => console.warn("What is open is not known.", error),
    );
    return () => {
      current = false;
    };
  }, [data, status, kept]);

  useEffect(() => {
    let current = true;
    const library = create_movement_library(SPECIES);
    Promise.all([
      load_kit(kit_url(SPECIES)),
      load_population(SPECIES),
      library("idle"),
      load_hands(SPECIES),
      load_expressions(SPECIES),
      list_movements(SPECIES),
      store.start(),
      load_open_signs(SPECIES).catch(() => ({ open: [] })),
    ])
      .then(
        ([kit, population, rest, { shapes }, expressions, listed, , now]) => {
          if (!current) return;
          const people = samples(population),
            before = resolve_signs(store.state().shapes)[last.id];
          // back to the entry one was at, if it is still there; what was judged and has changed since is a draft again
          if (before) {
            const again_open = now.open.some(
              ({ id: name, why }) => name === last.id && why === "changed",
            );
            set_id(last.id);
            set_history(
              begin(again_open ? { ...before, state: "draft" } : before),
            );
          } else set_position(0);
          if (!people.some(([name]) => name === last.who)) set_who(PLACE.who);
          if (!listed.manners.includes(last.manner)) set_manner("");
          set_data({
            kit,
            rest,
            people,
            expressions,
            library,
            // what one only stands, walks or carries in is no manner of signing
            manners: listed.manners,
            movements: listed.names.filter(
              (name) => ![...listed.under, ...listed.postures].includes(name),
            ),
            letters: Object.keys(shapes),
            kit_shapes: Object.keys(kit.hands.shapes),
            shapes: all_shapes(kit, people[0][1], shapes),
          });
        },
      )
      .catch((error) => {
        console.error(error);
        if (current) set_problem("failed");
      });
    return () => {
      current = false;
      store.close();
    };
  }, [store, last]);

  /**
   * The entry, changed. `coming`: still under the pointer. `by`: the slider it comes from; what one slider does in one go is one
   * step to undo.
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
      save(id, next);
    }
    set_history((current) =>
      coming || goes_on || !was
        ? change(current, next, coming || goes_on)
        : settle({ ...current, now: next }, was),
    );
  };
  const about = (values) => show({ ...latest.current, ...values });
  const move = (next, { alone = false, ...how } = {}) => {
    // asked while it is easy to answer: with the first change, once for every visit
    if (!asked) {
      const now = store.state().shapes,
        direct = Object.keys(now).filter((name) => now[name].of === id),
        before = resolve_signs(now);
      if (direct.length)
        set_asked({
          were: Object.fromEntries(direct.map((name) => [name, before[name]])),
          kept: Object.fromEntries(direct.map((name) => [name, now[name]])),
          share: null,
        });
    }
    // whatever is changed is a draft, until somebody has looked at it
    const before = latest.current.pose;
    show(
      {
        ...latest.current,
        state: "draft",
        pose:
          alike && !alone && before && next
            ? everywhere(before, next, position)
            : next,
      },
      how,
    );
  };
  const copy = () =>
    set_taken({
      name: `“${sign.meaning}” · ${moment_name(position)}`,
      position: structuredClone(here),
    });
  /** What was copied takes the place of this moment, or comes after it as one of its own. */
  const paste = (after) => {
    const to = after ? position + 1 : position,
      into = after ? add_sign_position(pose, position) : pose;
    from.current = null;
    move(paste_sign_position(into, to, taken.position), { alone: true });
    set_position(to);
  };
  const share = (yes) => {
    if (yes)
      for (const [name, entry] of Object.entries(asked.kept))
        store.change(name, entry);
    else hold(latest.current.pose, asked.were);
    set_asked({ ...asked, share: yes });
  };
  const go = (step) => {
    const next = step(history);
    if (next.now === history.now) return;
    set_history(next);
    save(id, next.now);
  };
  const go_to = (next) => {
    stage.current?.stop();
    from.current = null;
    set_id(next);
    set_position(0);
    set_leaving(false);
    set_asked(null);
    set_history(begin(whole(next)));
  };
  const add = (event) => {
    event.preventDefault();
    const meaning = fresh.trim();
    if (!meaning) return;
    set_fresh("");
    start(meaning, blank_sign(meaning, sign?.group ?? ""));
  };
  const start = (meaning, entry) => {
    const next = sign_id(meaning, Object.keys(signs));
    store.change(next, entry);
    go_to(next);
  };
  /** Another sign that follows this one, until something is changed in it. */
  const vary = () => {
    const meaning = `${sign.meaning.slice(0, 68)} ${text("variant_mark")}`;
    start(meaning, {
      ...sign,
      meaning,
      why: "",
      reads: "",
      context: "",
      note: "",
      credits: [],
      state: pose ? "draft" : "idea",
      of: id,
      pose: pose && {},
    });
  };
  const follow_again = (path) => {
    store.change(id, {
      ...kept[id],
      pose: path ? without_change(kept[id].pose, path) : {},
    });
    from.current = null;
    set_history(change(history, whole(id)));
  };
  const take_out = () => {
    store.change(id, { ...sign, meaning: "" });
    set_id(null);
    set_leaving(false);
    set_history(begin(null));
  };

  const pulled_hand = (which, values, when) => {
    const now = latest.current.pose,
      own = which === "l" && now.left === "own" ? "l" : "r";
    move(with_hand(now, position, own, values), { coming: when === "during" });
  };
  const bent = (values, when) =>
    move(with_body(latest.current.pose, position, values), {
      coming: when === "during",
    });
  const heard = useRef({});
  useEffect(() => {
    heard.current = { pulled_hand, bent };
  });
  useEffect(() => {
    if (!data) return undefined;
    try {
      stage.current = create_sign_stage(host.current, {
        kit: data.kit,
        file_url: kit_url(SPECIES),
        rest: data.rest,
        label: text("view"),
        view: view_of(last.view, SIGN_VIEWS),
        on_view: set_view,
        on_hand: (...all) => heard.current.pulled_hand(...all),
        on_body: (...all) => heard.current.bent(...all),
        on_choose: (what) => {
          set_joint(what?.joint ?? null);
          if (what?.side) set_side(what.side);
          if (what) fold(is_arm(what.joint) ? "hand" : "body", true);
        },
        on_failed: (what) => what === "webgl" && set_problem("failed"),
      });
      stage.current.set_shapes(data.shapes);
    } catch (error) {
      console.error(error);
      queueMicrotask(() => set_problem("failed"));
      return undefined;
    }
    return () => {
      stage.current.dispose();
      stage.current = null;
    };
  }, [data, last]);
  useEffect(() => {
    if (data)
      stage.current?.set_person(data.people.find(([name]) => name === who)[1]);
  }, [data, who]);
  const worn = pose?.face ?? null,
    face = useMemo(
      () => (worn && data?.expressions.get(worn)) || [],
      [data, worn],
    );
  const goes_with = pose?.movement ?? null,
    of = `${goes_with ?? ""} ${manner}`,
    laid = beneath.of === of ? beneath : null,
    ready = !!pose && !!laid;
  useEffect(() => {
    if (!data) return undefined;
    let current = true;
    beneath_sign(data.library, { movement: goes_with }, { manner }).then(
      (found) => current && set_beneath({ ...found, of }),
      (error) => {
        console.error(error);
        if (current) set_problem("failed");
      },
    );
    return () => {
      current = false;
    };
  }, [data, goes_with, manner, of]);
  useEffect(() => {
    stage.current?.set_sign(
      pose && {
        pose,
        face,
        movement: laid?.movement ?? null,
        manner: laid?.manner ?? null,
      },
      position,
    );
  }, [data, pose, face, laid, position]);
  const works = side === "l" && (pose?.left ?? "none") === "none" ? "r" : side;
  useEffect(() => {
    stage.current?.choose(
      here && joint ? { joint, side: is_arm(joint) ? works : null } : null,
    );
  }, [data, works, joint, here]);
  useEffect(() => {
    stage.current?.set_handles(handles);
  }, [data, handles]);

  const play = (over_and_over) => {
    if (playing) {
      stage.current?.stop();
      return;
    }
    set_playing(true);
    set_again(over_and_over);
    stage.current?.play(() => {
      set_playing(false);
      set_again(false);
    }, over_and_over);
  };
  const keys = (event) => {
    if (!sign || !(event.ctrlKey || event.metaKey)) return;
    if (event.target.closest("input, textarea")) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    go(key === "y" || event.shiftKey ? redo : undo);
  };

  const tree = useMemo(
      () =>
        sorted_signs(
          filter.state === CHANGED
            ? Object.fromEntries(
                Object.entries(signs).filter(([name]) => changed[name]),
              )
            : Object.fromEntries(
                Object.entries(signs).map(([name, each]) => [
                  name,
                  changed[name] && is_judged(each.state)
                    ? { ...each, state: "draft" }
                    : each,
                ]),
              ),
          filter.state === CHANGED ? { ...filter, state: "" } : filter,
        ),
      [signs, filter, changed],
    ),
    made = Object.values(signs).filter((each) => each.pose).length;
  const entries = (group) => (
    <>
      {group.signs.map(([name, each, depth]) => (
        <Entry
          style={{ paddingLeft: `${1.2 + depth * 0.9}rem` }}
          key={name}
          type="button"
          aria-current={name === id}
          $made={!!each.pose}
          $weighty={each.weight === "weighty"}
          title={`${text(`weight_${each.weight}`)} · ${text(`state_${each.state}`)}`}
          onClick={() => go_to(name)}
        >
          {depth > 0 && "↳ "}
          {each.meaning}
          {changed[name] && <small title={text("changed_since")}> ●</small>}
        </Entry>
      ))}
      {group.groups.map((inner) => (
        <Group
          key={inner.path}
          group={inner}
          open={!closed.includes(inner.path)}
          on_toggle={(value) =>
            set_closed((now) =>
              now.includes(inner.path) !== value
                ? now
                : value
                  ? now.filter((path) => path !== inner.path)
                  : [...now, inner.path],
            )
          }
        >
          {entries(inner)}
        </Group>
      ))}
    </>
  );
  // the hand that is worked on: of a mirrored left one it is the right one
  const own = works === "l" && pose?.left === "own" ? "l" : "r",
    hand = here?.[own];
  const set_hand = (values, how) =>
    move(with_hand(pose, position, own, values), how);
  const reach = sign ? reached_by(signs, "of", id) : [],
    parts = made_of({ of: sign?.of, pose }),
    own_changes = sign?.of ? list_changes(kept[id]?.pose) : [];
  const shape_label = (name) =>
    PLAIN.includes(name) ? text(`shape_${name}`) : act_label(name);
  /** "sign excluding-you" by what it means; "hand A" and the like as they are. */
  const part_label = (part) =>
    part.startsWith("sign ")
      ? `“${signs[part.slice(5)]?.meaning ?? part.slice(5)}”`
      : part === "pose"
        ? text("part_itself")
        : act_label(part);
  const name_of_change = ({ what, position: i, side: hand_side }) =>
    [
      i !== null &&
        (i
          ? text("change_position").replace("{number}", i)
          : hand_text("position_first")),
      hand_side && hand_text(`side_${hand_side}`),
      text(`change_${what}`),
    ]
      .filter(Boolean)
      .join(" · ");
  const by = `${position} ${own}`,
    ways = hand && ways_of(hand.wrist);
  /** Points the hand; where the palm would face along the fingers, it takes the next way round. */
  const turn_to = ({ fingers, palm }) =>
    set_hand({
      wrist: [palm, "down", "self"]
        .map((way) => wrist_for(WAYS[fingers], WAYS[way]))
        .find(Boolean),
    });
  return (
    <Workspace onKeyDown={keys}>
      <Vocabulary aria-label={text("vocabulary")}>
        <input
          type="search"
          placeholder={text("search")}
          aria-label={text("search")}
          value={filter.search}
          onChange={(event) =>
            set_filter({ ...filter, search: event.target.value })
          }
        />
        <Row style={{ flexWrap: "nowrap" }}>
          {[
            ["weight", WEIGHTS],
            ["state", [...STATES, CHANGED]],
          ].map(([name, values]) => (
            <select
              key={name}
              aria-label={text(name)}
              value={filter[name]}
              onChange={(event) =>
                set_filter({ ...filter, [name]: event.target.value })
              }
            >
              <option value="">{text(`any_${name}`)}</option>
              {values.map((value) => (
                <option key={value} value={value}>
                  {text(`${name}_${value}`)}
                </option>
              ))}
            </select>
          ))}
        </Row>
        <Entries ref={list}>
          {entries(tree)}
          {!tree.count && (
            <InventoryCaption>
              {text(Object.keys(signs).length ? "none_found" : "none_yet")}
            </InventoryCaption>
          )}
        </Entries>
        <form onSubmit={add}>
          <input
            value={fresh}
            maxLength={80}
            placeholder={text("new")}
            aria-label={text("new")}
            onChange={(event) => set_fresh(event.target.value)}
          />
          <button
            type="submit"
            aria-label={text("add")}
            title={text("add")}
            disabled={!fresh.trim()}
          >
            <FontAwesomeIcon icon={faPlus} />
          </button>
        </form>
        <InventoryCaption role="status">
          {text("counted")
            .replace("{count}", Object.keys(signs).length)
            .replace("{made}", made)}{" "}
          {!clash.length && hand_text(status)}
        </InventoryCaption>
      </Vocabulary>
      <Stage>
        <Top>
          <h3>{sign?.meaning ?? text("choose")}</h3>
          <Tools role="toolbar" aria-label={hand_text("tools")}>
            <Tool
              icon={faCopy}
              label={
                here
                  ? text("copy_moment").replace(
                      "{moment}",
                      moment_name(position),
                    )
                  : text("copy_none")
              }
              disabled={!here}
              on_click={copy}
            />
            <Tool
              icon={faPaste}
              label={
                taken && here
                  ? text("paste_moment")
                      .replace("{from}", taken.name)
                      .replace("{moment}", moment_name(position))
                  : text("paste_none")
              }
              disabled={!taken || !here}
              on_click={() => paste(false)}
            />
            <Tool
              icon={faFileCirclePlus}
              label={
                taken && here
                  ? text("paste_after")
                      .replace("{from}", taken.name)
                      .replace("{moment}", moment_name(position))
                  : text("paste_none")
              }
              disabled={
                !taken || !here || pose.positions.length >= MOST_POSITIONS
              }
              on_click={() => paste(true)}
            />
            <Tool
              icon={faRotateLeft}
              label={hand_text("undo")}
              disabled={!history.past.length}
              on_click={() => go(undo)}
            />
            <Tool
              icon={faRotateRight}
              label={hand_text("redo")}
              disabled={!history.next.length}
              on_click={() => go(redo)}
            />
            <Tool
              icon={playing && !again ? faStop : faPlay}
              label={text("play")}
              disabled={!ready || (playing && again)}
              on_click={() => play(false)}
            />
            <Tool
              icon={playing && again ? faStop : faRepeat}
              label={text("play_again")}
              disabled={!ready || (playing && !again)}
              on_click={() => play(true)}
            />
          </Tools>
        </Top>
        <Picture>
          <div ref={host} style={{ position: "absolute", inset: 0 }} />
          {(problem || !data) && (
            <InventoryStatus role="status">
              {hand_text(problem ?? "loading")}
            </InventoryStatus>
          )}
        </Picture>
        {pose?.positions.length > 0 && (
          <Row role="group" aria-label={hand_text("position")}>
            <span>{text("at_position")}</span>
            {pose.positions.map(({ at }, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === position}
                style={i === position ? { fontWeight: "bold" } : undefined}
                title={`${at.toFixed(2)} s`}
                onClick={() => set_position(i)}
              >
                {i || hand_text("position_first")}
              </button>
            ))}
            {pose.positions.length > 1 && (
              <label>
                <input
                  type="checkbox"
                  checked={alike}
                  onChange={(event) => set_alike(event.target.checked)}
                />{" "}
                {text("alike")}
              </label>
            )}
          </Row>
        )}
        <Row>
          <span>{hand_text("look")}</span>
          {Object.keys(SIGN_VIEWS).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => stage.current?.look(view)}
            >
              {text(`look_${view}`)}
            </button>
          ))}
        </Row>
        <Choice
          label={text("manner")}
          value={manner}
          values={["", ...(data?.manners ?? [])]}
          name={(each) => (each ? act_label(each) : text("manner_none"))}
          on_change={set_manner}
        />
        <InventoryCaption>{text("help")}</InventoryCaption>
      </Stage>
      <InventoryControls ref={panel}>
        {data && (
          <>
            {sign && changed[id] && (
              <InventoryCaption role="status">
                {text("changed_since")} {changed[id].map(part_label).join(", ")}
              </InventoryCaption>
            )}
            {asked && (
              <div role="group" aria-label={text("share")}>
                <p>
                  {text("share").replace(
                    "{signs}",
                    Object.values(asked.were)
                      .map(({ meaning }) => `“${meaning}”`)
                      .join(", "),
                  )}
                </p>
                <Row>
                  {[true, false].map((yes) => (
                    <button
                      key={String(yes)}
                      type="button"
                      aria-pressed={asked.share === yes}
                      onClick={() => share(yes)}
                    >
                      {text(yes ? "share_yes" : "share_no")}
                    </button>
                  ))}
                </Row>
              </div>
            )}
            {sign && !here && (
              <>
                <InventoryCaption>
                  {text(pose ? "only_movement" : "not_made")}
                </InventoryCaption>
                <button
                  type="button"
                  onClick={() => move({ ...BLANK_POSE, movement: goes_with })}
                >
                  {text(pose ? "add_hands" : "make")}
                </button>
              </>
            )}
            {sign && (
              <Choice
                label={text("movement")}
                value={goes_with ?? ""}
                values={["", ...data.movements]}
                name={(each) =>
                  each ? act_label(each) : text("movement_none")
                }
                on_change={(name) => move(with_movement(pose, name || null))}
              />
            )}
            {pose && (
              <Choice
                label={text("turned")}
                value={pose.turned ? 180 : 0}
                values={[0, 180]}
                name={(each) => text(`turned_${each}`)}
                on_change={(each) => move(with_turned(pose, Number(each)))}
              />
            )}
            {clash.includes(id) && (
              <div role="alert">
                {text("clash")}
                <Row>
                  <button type="button" onClick={() => store.settle(id, true)}>
                    {hand_text("clash_mine")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      store.settle(id, false);
                      go_to(id);
                    }}
                  >
                    {hand_text("clash_theirs")}
                  </button>
                </Row>
              </div>
            )}
            {sign && (
              <Section {...section("about")}>
                <Words
                  key={`${id} meaning`}
                  label={text("meaning")}
                  value={sign.meaning}
                  on_change={(value) =>
                    value.trim() && about({ meaning: value.trim() })
                  }
                />
                <Words
                  key={`${id} group`}
                  label={text("group")}
                  value={sign.group}
                  list="sign-groups"
                  on_change={(group) => about({ group: group.trim() })}
                />
                <datalist id="sign-groups">
                  {groups_of(signs).map((group) => (
                    <option key={group} value={group} />
                  ))}
                </datalist>
                <Choice
                  label={text("weight")}
                  value={sign.weight}
                  values={WEIGHTS}
                  name={(each) => text(`weight_${each}`)}
                  on_change={(weight) => about({ weight })}
                />
                <Choice
                  label={text("origin")}
                  value={sign.origin.kind}
                  values={ORIGINS}
                  name={(each) => text(`origin_${each}`)}
                  on_change={(kind) =>
                    about({ origin: { ...sign.origin, kind } })
                  }
                />
                <Words
                  key={`${id} from`}
                  label={text("origin_from")}
                  value={sign.origin.from}
                  on_change={(value) =>
                    about({ origin: { ...sign.origin, from: value } })
                  }
                />
                {["why", "reads", "context", "note"].map((name) => (
                  <Words
                    key={`${id} ${name}`}
                    label={text(name)}
                    value={sign[name]}
                    rows={3}
                    on_change={(value) => about({ [name]: value })}
                  />
                ))}
                <Choice
                  label={text("state")}
                  value={sign.state}
                  values={STATES}
                  name={(each) => text(`state_${each}`)}
                  on_change={(state) => about({ state })}
                />
                <Words
                  key={`${id} credits`}
                  label={text("credits")}
                  value={sign.credits.join("; ")}
                  on_change={(value) =>
                    about({
                      credits: value
                        .split(";")
                        .map((each) => each.trim())
                        .filter(Boolean)
                        .slice(0, 8),
                    })
                  }
                />
                <button type="button" onClick={vary}>
                  {text("vary")}
                </button>
                {reach.length > 0 ? (
                  <InventoryCaption>{text("remove_not")}</InventoryCaption>
                ) : leaving ? (
                  <Row role="alert">
                    {text("remove_sure")}
                    <button type="button" onClick={take_out}>
                      {text("remove_yes")}
                    </button>
                    <button type="button" onClick={() => set_leaving(false)}>
                      {text("remove_no")}
                    </button>
                  </Row>
                ) : (
                  <button type="button" onClick={() => set_leaving(true)}>
                    {text("remove")}
                  </button>
                )}
              </Section>
            )}
            {sign && (
              <Section {...section("cascade")}>
                {sign.of && (
                  <>
                    <div>
                      {text("variant_of")}{" "}
                      <button type="button" onClick={() => go_to(sign.of)}>
                        {signs[sign.of]?.meaning ?? sign.of}
                      </button>
                    </div>
                    {own_changes.length > 0 ? (
                      <div>
                        {text("own_changes")}
                        {own_changes.map((each) => (
                          <Row key={each.path.join(" ")}>
                            <span>{name_of_change(each)}</span>
                            <button
                              type="button"
                              title={text("follow_again_help")}
                              onClick={() => follow_again(each.path)}
                            >
                              {text("follow_again")}
                            </button>
                          </Row>
                        ))}
                      </div>
                    ) : (
                      <InventoryCaption>{text("no_changes")}</InventoryCaption>
                    )}
                    <button
                      type="button"
                      onClick={() => show({ ...sign, of: null })}
                    >
                      {text("independent")}
                    </button>
                  </>
                )}
                <div>
                  {text("made_of")}{" "}
                  {[
                    ...parts.shapes.map((name) =>
                      text("part_hand").replace("{name}", shape_label(name)),
                    ),
                    parts.movement &&
                      text("part_movement").replace(
                        "{name}",
                        act_label(parts.movement),
                      ),
                    parts.face &&
                      text("part_face").replace(
                        "{name}",
                        act_label(parts.face),
                      ),
                  ]
                    .filter(Boolean)
                    .join(", ") || text("part_none")}
                </div>
                <div>
                  {text("reaches")}{" "}
                  {reach.length
                    ? reach.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => go_to(name)}
                        >
                          {signs[name].meaning}
                        </button>
                      ))
                    : text("reaches_none")}
                </div>
              </Section>
            )}
            {here && (
              <>
                <Section {...section("hand")}>
                  <Choice
                    label={text("left")}
                    value={pose.left}
                    values={LEFT}
                    name={(each) => text(`left_${each}`)}
                    on_change={(left) => {
                      move(with_left(pose, left));
                      set_side(left === "own" ? "l" : "r");
                    }}
                  />
                  {pose.left === "own" && (
                    <Row role="group" aria-label={text("which")}>
                      {["r", "l"].map((each) => (
                        <button
                          key={each}
                          type="button"
                          aria-pressed={works === each}
                          onClick={() => set_side(each)}
                        >
                          {hand_text(`side_${each}`)}
                        </button>
                      ))}
                    </Row>
                  )}
                  <label>
                    {text("shape")}
                    <select
                      value={hand.shape}
                      onChange={(event) =>
                        set_hand({ shape: event.target.value })
                      }
                    >
                      {[
                        ["shapes_plain", PLAIN],
                        [
                          "shapes_kit",
                          [
                            ...data.kit_shapes,
                            ...data.letters.filter(
                              (name) =>
                                name.length > 1 &&
                                !PLAIN.includes(name) &&
                                !data.kit_shapes.includes(name),
                            ),
                          ],
                        ],
                        [
                          "shapes_letters",
                          data.letters.filter((name) => name.length === 1),
                        ],
                      ].map(([name, list]) => (
                        <optgroup key={name} label={text(name)}>
                          {list.map((each) => (
                            <option key={each} value={each}>
                              {PLAIN.includes(each)
                                ? text(`shape_${each}`)
                                : name === "shapes_kit"
                                  ? act_label(each)
                                  : each}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <Choice
                    label={text("near")}
                    value={hand.near}
                    values={SPOTS.filter(
                      (each) =>
                        each !== "palm" || (own === "r" && pose.left === "own"),
                    )}
                    name={(each) => text(`near_${each}`)}
                    on_change={(near) =>
                      set_hand({
                        near,
                        arm: near === "free" ? [0, 0, 0] : [0, 0, 6],
                      })
                    }
                  />
                  <Triple
                    name="arm"
                    value={hand.arm}
                    limits={SIGN_ARM}
                    suffix=" cm"
                    labels={["arm_out", "arm_up", "arm_ahead"].map(hand_text)}
                    by={by}
                    on_change={(arm, how) => set_hand({ arm }, how)}
                  />
                  {["fingers", "palm"].map((what) => (
                    <Choice
                      key={what}
                      label={text(what)}
                      value={ways[what]}
                      values={Object.keys(WAYS).filter(
                        (way) =>
                          what === "fingers" ||
                          wrist_for(WAYS[ways.fingers], WAYS[way]),
                      )}
                      name={(way) => text(`way_${way}`)}
                      on_change={(way) => turn_to({ ...ways, [what]: way })}
                    />
                  ))}
                  <Choice
                    label={text("touch")}
                    value={hand.touch ?? "none"}
                    values={["none", ...DIGITS]}
                    name={(each) =>
                      each === "none"
                        ? text("touch_none")
                        : hand_text(`digit_${each}`)
                    }
                    on_change={(each) =>
                      set_hand({ touch: each === "none" ? null : each })
                    }
                  />
                  <Triple
                    name="wrist"
                    value={hand.wrist}
                    limits={SIGN_WRIST}
                    suffix="°"
                    labels={["wrist_bend", "wrist_aside", "wrist_turn"].map(
                      hand_text,
                    )}
                    by={by}
                    on_change={(wrist, how) => set_hand({ wrist }, how)}
                  />
                  <PreviewRange
                    label={text("elbow")}
                    value={Math.round(hand.elbow ?? 0)}
                    min={SIGN_ELBOW[0]}
                    max={SIGN_ELBOW[1]}
                    step={1}
                    suffix="°"
                    on_change={(elbow) =>
                      set_hand({ elbow }, { by: `elbow ${by}` })
                    }
                  />
                  <Triple
                    name="shoulder"
                    value={hand.shoulder ?? [0, 0]}
                    limits={SIGN_SHOULDER}
                    suffix="°"
                    labels={["shoulder_up", "shoulder_ahead"].map(text)}
                    by={by}
                    on_change={(shoulder, how) => set_hand({ shoulder }, how)}
                  />
                </Section>
                <Section {...section("body")}>
                  <Triple
                    name="head"
                    value={here.head}
                    limits={SIGN_HEAD}
                    suffix="°"
                    labels={["head_down", "head_turn", "head_tip"].map(text)}
                    by={by}
                    on_change={(head, how) =>
                      move(with_body(pose, position, { head }), how)
                    }
                  />
                  <Triple
                    name="trunk"
                    value={here.trunk}
                    limits={SIGN_TRUNK}
                    suffix="°"
                    labels={["trunk_down", "trunk_turn", "trunk_tip"].map(text)}
                    by={by}
                    on_change={(trunk, how) =>
                      move(with_body(pose, position, { trunk }), how)
                    }
                  />
                  <Choice
                    label={text("face")}
                    value={pose.face ?? ""}
                    values={["", ...data.expressions.keys()]}
                    name={(each) =>
                      each ? act_label(each) : text("face_none")
                    }
                    on_change={(name) => move({ ...pose, face: name || null })}
                  />
                </Section>
                <Section {...section("motion")}>
                  <Row role="group" aria-label={hand_text("position")}>
                    {pose.positions.map(({ at }, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={i === position}
                        title={`${at.toFixed(2)} s`}
                        onClick={() => set_position(i)}
                      >
                        {i || hand_text("position_first")}
                      </button>
                    ))}
                  </Row>
                  <Row>
                    <button
                      type="button"
                      disabled={pose.positions.length >= MOST_POSITIONS}
                      onClick={() => {
                        move(add_sign_position(pose, position));
                        set_position(position + 1);
                      }}
                    >
                      {hand_text("position_add")}
                    </button>
                    <button
                      type="button"
                      disabled={pose.positions.length < 2}
                      onClick={() => {
                        move(remove_sign_position(pose, position));
                        set_position(Math.max(0, position - 1));
                      }}
                    >
                      {hand_text("position_remove")}
                    </button>
                  </Row>
                  {position > 0 && (
                    <>
                      <PreviewRange
                        label={hand_text("position_step")}
                        value={
                          Math.round(
                            (here.at - pose.positions[position - 1].at) * 100,
                          ) / 100
                        }
                        min={0.05}
                        max={1.5}
                        step={0.01}
                        suffix=" s"
                        on_change={(value) =>
                          move(with_sign_step(pose, position, value), {
                            by: `step ${position}`,
                          })
                        }
                      />
                      <label>
                        <input
                          type="checkbox"
                          checked={
                            here.stop || position === pose.positions.length - 1
                          }
                          disabled={position === pose.positions.length - 1}
                          onChange={(event) =>
                            move(
                              with_body(pose, position, {
                                stop: event.target.checked,
                              }),
                            )
                          }
                        />
                        {hand_text("position_stop")}
                      </label>
                    </>
                  )}
                </Section>
              </>
            )}
            <Section {...section("general")}>
              <Choice
                label={hand_text("docent")}
                value={who}
                values={data.people.map(([name]) => name)}
                name={(each) =>
                  text(`docent_${each}`).replace(
                    "{code}",
                    data.people.find(([name]) => name === each)[1].id,
                  )
                }
                on_change={set_who}
              />
              <label>
                <input
                  type="checkbox"
                  checked={handles}
                  onChange={(event) => set_handles(event.target.checked)}
                />
                {text("handles")}
              </label>
            </Section>
          </>
        )}
      </InventoryControls>
    </Workspace>
  );
}
