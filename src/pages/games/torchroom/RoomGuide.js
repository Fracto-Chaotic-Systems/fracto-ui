/**
 * Going through a torch room by arrows, as on the pictures of a map: which arrows there are, from where one is and looks, and
 * the walk to the one that is chosen, along the middle of the carpet (`RoomPaths.js`). Pure numbers.
 *
 * An arrow is { key, kind, at: [x, z], y, way: [x, z], stops }. `kind`: "ahead" lies on the carpet at a stop that one can go on to;
 * "round" floats at a pedestal that the way ahead goes round, and hides; "turn" floats at a crossing, a little way into what branches off; "back" floats where there is no other arrow, as at a dead end. `stops`: what one goes over
 * to get there, in order.
 */
import { create_room_routes, way_between } from "./RoomRoute.js";

const { PI, abs, atan2, cos, exp, hypot, max, min, sign, sin, sqrt } = Math;

export const GUIDE = Object.freeze({
  speed: 1.25, // metres a second
  starts: 1.8, // metres a second, each second
  stops: 1.4,
  turn: 2.2, // radians a second
  looks: 0.9, // metres ahead to where one faces, round a bend
  tilt: -0.2, // radians: the carpet ahead is in the picture
});
const FAR = 7.5; // metres to which arrows lie ahead
const MANY = 4;
const NEAR = 0.9; // metres: nearer it would lie under one's feet
const DECIDE = 3.4; // metres before a turning at which it is shown
const STRAIGHT = (48 * PI) / 180; // what still counts as ahead
const ASIDE = (138 * PI) / 180; // and as a turn; beyond that it is back
const FLOAT = { ahead: 1.3, aside: 0.55 }; // metres from the turning
// On the way to a docent, which one keeps in the middle of the view:
const VISIT = {
  starts: 1.2, // metres a second, each second
  jerk: 0.5, // metres a second, each second, each second: how softly one comes to rest, over about 2 seconds and 0.9 metres
  spins: 7, // radians a second, each second
  round: 0.25, // metres before and after a corner in which the way bends
  swing: 1.4, // radians a second by which the view may turn because one walks past
};
const AWAY = 0.6; // radians aside of a docent from which one looks for the way on
const OWN = 0.25; // radians up and down, after which the view is left as the player wants it
const CALMS = 1.8; // per second: how the view comes back after one looked about

const wrap = (angle) => angle - 2 * PI * Math.round(angle / (2 * PI));
const facing = (yaw) => [-sin(yaw), -cos(yaw)];
const yaw_of = ([x, z]) => atan2(-x, -z);
/** How far a direction is to the left of another, in radians. */
const left_of = (from, to) => wrap(yaw_of(to) - yaw_of(from));

/** `net`: as of `room_paths`. */
export function create_room_guide(net) {
  const { stops, ways } = net,
    routes = create_room_routes(net);
  let here = "centre", // the stop one stands on, or null: somewhere else
    met = null, // the docent one speaks with, as of `place_before`
    route = null; // { points, along, total, s, left: [{ id, s, way, round }], from, heading, speed, meet }

  const leg = (from, to) => {
    const way = ways.get(from).find((one) => one.to === to);
    return {
      id: to,
      points: way.points.slice(1),
      way: way.in,
      round: way.round,
    };
  };
  const branches = (id, from) => ways.get(id).filter(({ to }) => to !== from);

  const arrow_ahead = (id, way, list, round = null) =>
    round
      ? {
          key: `round ${id}`,
          kind: "round",
          side: way[0] < 0 ? "left" : "right", // on which the way goes round
          at: round,
          y: stops.get(id).y,
          way,
          stops: list,
        }
      : {
          key: `ahead ${id}`,
          kind: "ahead",
          at: stops.get(id).at,
          y: stops.get(id).y,
          way,
          stops: list,
        };
  const arrow_turn = ({ at, y }, id, { to, out }, left, looks, list) => ({
    key: `turn ${id} ${to}`,
    kind: "turn",
    side: left > 0 ? "left" : "right",
    at: at.map((v, k) => v + looks[k] * FLOAT.ahead + out[k] * FLOAT.aside),
    y,
    way: out,
    stops: [...list, to],
  });
  /** For one who looks at nothing that leads on: to what is most behind. */
  const arrow_back = (at, y, looks, list, ways_out) => {
    const { way } = ways_out
      .map((one) => ({ way: one, off: abs(left_of(looks, one.out)) }))
      .sort((a, b) => b.off - a.off)[0];
    return {
      key: "back",
      kind: "back",
      at: at.map((v, k) => v + looks[k] * FLOAT.ahead),
      y,
      way: way.out,
      stops: [...list, way.to],
    };
  };
  /** What branches off at a stop, for who comes or looks that way. */
  const arrows_aside = (id, came_from, looks, list, but = null) =>
    (stops.get(id).crossing ? branches(id, came_from) : [])
      .filter(({ to }) => to !== but)
      .map((way) => ({ way, left: left_of(looks, way.out) }))
      .filter(({ left }) => abs(left) > STRAIGHT && abs(left) <= ASIDE)
      .map(({ way, left }) => {
        return arrow_turn(stops.get(id), id, way, left, looks, list);
      });
  const straight_on = (id, came_from, looks) =>
    branches(id, came_from)
      .map((way) => ({ way, off: abs(left_of(looks, way.out)) }))
      .filter(({ off }) => off <= STRAIGHT)
      .sort((a, b) => a.off - b.off)[0]?.way;

  /** Arrows from a stop onward, as straight as it goes. */
  function onward(out, { id, from, looks, far, list }) {
    let [now, before, way, metres, path] = [id, from, looks, far, list];
    while (
      out.filter(({ kind }) => kind === "ahead" || kind === "round").length <
      MANY
    ) {
      const next = straight_on(now, before, way);
      if (!next) break;
      metres += next.long;
      if (metres > FAR) break;
      path = [...path, next.to];
      out.push(arrow_ahead(next.to, next.in, path, next.round));
      [before, now, way] = [now, next.to, next.in];
    }
  }

  /** The way as it would go on after the end, to face that way on arrival. */
  const beyond = ({ id, way }, from) =>
    straight_on(id, from, way)?.points ?? [];

  /** Where the way is after so many metres. */
  function on_route(s) {
    const { points, along, total, beyond: more } = route;
    let rest = s - total;
    for (let i = 1; rest > 0 && i < more.length; i++) {
      const [a, b] = [more[i - 1], more[i]],
        far = hypot(b[0] - a[0], b[1] - a[1]);
      if (rest <= far) return a.map((v, k) => v + ((b[k] - v) * rest) / far);
      rest -= far;
    }
    let i = 1;
    while (i < points.length - 1 && along[i] < s) i++;
    const t = min(
      1,
      max(0, (s - along[i - 1]) / (along[i] - along[i - 1] || 1)),
    );
    return [0, 1].map(
      (k) => points[i - 1][k] + (points[i][k] - points[i - 1][k]) * t,
    );
  }

  /** Arrows for one who stands beside a stop, as before a docent. */
  function arrows_between(at, looks) {
    const out = [],
      links = routes.links(at).map((one) => ({
        ...one,
        left: left_of(looks, one.out),
      })),
      y = stops.get(links[0].to).y,
      ahead = links
        .filter(({ left }) => abs(left) <= STRAIGHT)
        .sort((a, b) => abs(a.left) - abs(b.left))[0];
    if (ahead) {
      const { to, way, long, round } = ahead;
      if (long > NEAR) out.push(arrow_ahead(to, way, [to], round));
      onward(out, { id: to, from: null, looks: way, far: long, list: [to] });
    }
    // on the path of a tier one can go on to either side
    if (!routes.in_basin(at))
      for (const one of links)
        if (abs(one.left) > STRAIGHT && abs(one.left) <= ASIDE)
          out.push(arrow_turn({ at, y }, "here", one, one.left, looks, []));
    if (!out.length) out.push(arrow_back(at, y, looks, [], links));
    return out;
  }

  /** The way with its corners rounded: points a little apart, each the middle of its surroundings. */
  function rounded(points) {
    const along = [0];
    points
      .slice(1)
      .forEach((p, i) =>
        along.push(along[i] + hypot(p[0] - points[i][0], p[1] - points[i][1])),
      );
    const total = along.at(-1),
      many = Math.ceil(total / 0.05);
    if (many < 3) return points;
    let k = 1;
    const even = Array.from({ length: many + 1 }, (_, i) => {
      const s = (total * i) / many;
      while (k < points.length - 1 && along[k] < s) k++;
      const t = min(1, (s - along[k - 1]) / (along[k] - along[k - 1] || 1));
      return points[k - 1].map((v, c) => v + (points[k][c] - v) * t);
    });
    const wide = Math.round((VISIT.round * many) / total);
    return even.map((_, i) => {
      const w = min(wide, i, many - i);
      let [x, z] = [0, 0];
      for (let n = i - w; n <= i + w; n++) {
        x += even[n][0];
        z += even[n][1];
      }
      return [x / (2 * w + 1), z / (2 * w + 1)];
    });
  }

  /** Sets out over `legs`: [{ id, points, way, round }], the speed as it is. */
  function set_out(legs, { from, at, yaw, meet = null }) {
    const points = [[...at]],
      left = [],
      along = [0];
    for (const { id, points: piece, way, round } of legs) {
      for (const point of piece) {
        const last = points.at(-1),
          far = hypot(point[0] - last[0], point[1] - last[1]);
        if (far < 1e-6) continue;
        points.push(point);
        along.push(along.at(-1) + far);
      }
      left.push({ id, s: along.at(-1), way, round });
    }
    if (points.length < 2) {
      points.push([...at]);
      along.push(0);
    }
    const goes = route && on_route(route.s + 0.1),
      // whoever turns round on the way stops first
      keeps = goes
        ? max(
            0,
            cos(left_of(way_between(at, goes), way_between(at, points[1]))),
          )
        : 0;
    route = {
      points,
      along,
      total: along.at(-1),
      beyond: meet ? [] : beyond(left.at(-1), left.at(-2)?.id ?? from),
      s: 0,
      left,
      from,
      heading: meet ? yaw : (route?.heading ?? yaw),
      speed: (route?.speed ?? 0) * keeps,
      spin: route?.spin ?? 0,
      meet,
    };
    here = met = null;
    return true;
  }

  /**
   * The next moment on the way to a docent. Whichever way one walks, ahead, aside or backwards, the docent is in the middle of the view: first
   * one turns to it, then the view goes along with every step, without lagging behind.
   */
  function step_to_docent(pitch, feet, seconds) {
    const r = route,
      { meet } = r,
      remains = r.total - r.s,
      [x, z] = on_route(r.s),
      seen_from = (px, pz) => yaw_of([meet.face[0] - px, meet.face[1] - pz]),
      far = hypot(meet.face[0] - x, meet.face[1] - z),
      // one sets out when the docent is well in the picture
      clear = min(
        1,
        max(0, (cos(wrap(seen_from(x, z) - r.heading)) - 0.4) / 0.5),
      ),
      wanted = min(
        GUIDE.speed * clear,
        VISIT.swing * far,
        (VISIT.jerk / 2) * ((6 * remains) / VISIT.jerk) ** (2 / 3) + 0.004,
      );
    r.speed = max(
      0,
      r.speed +
        max(-6 * seconds, min(VISIT.starts * seconds, wanted - r.speed)),
    );
    r.s = min(r.total, r.s + r.speed * seconds);
    const at = on_route(r.s),
      wants = seen_from(...at);
    r.heading += wrap(wants - seen_from(x, z)); // because one moved
    const off = wrap(wants - r.heading),
      spin = sign(off) * min(GUIDE.turn, 3 * abs(off));
    r.spin =
      r.spin +
      max(-VISIT.spins * seconds, min(VISIT.spins * seconds, spin - r.spin));
    r.heading += r.spin * seconds;
    const up = atan2(
        meet.above + meet.y - feet,
        hypot(meet.face[0] - at[0], meet.face[1] - at[1]),
      ),
      looks = pitch + (up - pitch) * (1 - exp(-4 * seconds));
    if (r.total - r.s < 0.002 && abs(off) < 0.01 && abs(up - looks) < 0.01) {
      here = routes.stop_at(at);
      met = meet;
      route = null;
    }
    return { at, yaw: r.heading, pitch: looks };
  }

  function arrows_at({ at, yaw }) {
    const out = [];
    // on the way to a docent there is nothing to decide
    if (route?.meet) return out;
    if (route) {
      const { s, left } = route;
      let before = route.from,
        asked = false; // one decision at a time
      left.forEach(({ id, s: there, way, round }, i) => {
        const list = left.slice(0, i + 1).map((one) => one.id);
        if (there - s > NEAR) out.push(arrow_ahead(id, way, list, round));
        if (!asked && there - s < DECIDE) {
          const aside = arrows_aside(id, before, way, list, left[i + 1]?.id);
          out.push(...aside);
          asked = aside.length > 0;
        }
        before = id;
      });
      const last = left.at(-1);
      onward(out, {
        id: last.id,
        from: left.at(-2)?.id ?? route.from,
        looks: last.way,
        far: last.s - s,
        list: left.map(({ id }) => id),
      });
      return out;
    }
    const looks = facing(yaw),
      base = here ?? routes.stop_at(at);
    if (!base) return arrows_between(at, looks);
    onward(out, { id: base, from: null, looks, far: 0, list: [] });
    const turns = arrows_aside(base, null, looks, []);
    out.push(...turns);
    if (!turns.length) {
      // nothing to decide here, perhaps at the next stop
      const next = out.find((one) => one.stops.length === 1);
      if (next)
        out.push(
          ...arrows_aside(next.stops.at(-1), base, next.way, next.stops),
        );
    }
    // a dead end, or one looks at a wall: the way out is behind
    if (!out.length)
      out.push(arrow_back(at, stops.get(base).y, looks, [], ways.get(base)));
    return out;
  }

  return {
    /** Back to the disk, or wherever one is put. */
    begin(id = "centre") {
      here = id;
      met = route = null;
    },
    /** Whoever walks by themselves leaves the ways. */
    let_go() {
      here = met = route = null;
    },
    travelling: () => !!route,
    /** The stop that one goes to, or stands on. */
    goal: () => route?.left.at(-1).id ?? here,
    /** The code of the docent one speaks with, or null. */
    met: () => met?.code ?? null,
    /** How one looks it in the eyes: { yaw, pitch }, or null. */
    eyes: () => met,
    /** The code of the docent one is on the way to, or null. */
    going: () => route?.meet?.code ?? null,

    /** The conversation is over: one still stands there, but is free to go anywhere. */
    part() {
      met = null;
    },

    /**
     * `at`: [x, z], `yaw`: where one looks. In conversation with a docent nothing floats; who looks away finds the arrows on
     * the carpet, and leaves by them.
     */
    arrows(view) {
      const all = arrows_at(view);
      return met ? all.filter(({ kind }) => kind === "ahead") : all;
    },

    /** Goes to where an arrow points, from where one is, without a halt if one is on the way already. */
    go({ stops: list }, { at, yaw }) {
      const legs = [];
      let from = null;
      if (route) {
        const { along, s, left } = route;
        if (left[0].id !== list[0]) return false;
        from = route.from;
        // the rest of the piece one is on
        legs.push({
          ...left[0],
          points: route.points.filter(
            (_, i) => along[i] > s && along[i] <= left[0].s + 1e-9,
          ),
        });
      } else {
        from = here ?? routes.stop_at(at);
        if (from) legs.push(leg(from, list[0]));
        else {
          const link = routes.links(at).find(({ to }) => to === list[0]);
          if (!link) return false;
          legs.push({ ...link, id: link.to });
        }
      }
      list.slice(1).forEach((id, i) => legs.push(leg(list[i], id)));
      return set_out(legs, { from, at, yaw });
    },

    /**
     * Goes to a docent, by the shortest way, and faces it: { code, at: [x, z], yaw, pitch }, as of `place_before`. From anywhere,
     * also on the way to somewhere else, but not out of a conversation.
     */
    visit(meet, { at, yaw }) {
      if (met) return false;
      const legs = routes.find(at, meet.at),
        points = rounded([at, ...legs.flatMap((one) => one.points)]);
      return set_out([{ ...legs.at(-1), points: points.slice(1) }], {
        from: null,
        at,
        yaw,
        meet,
      });
    },

    /**
     * The next moment of the walk: { at, yaw, pitch }, or null if one stands. `held`: the picture is being dragged, and one looks
     * where one likes meanwhile.
     */
    step({ yaw, pitch, held = false, feet = 0 }, seconds) {
      if (!route) return null;
      if (route.meet) return step_to_docent(pitch, feet, seconds);
      const r = route,
        remains = r.total - r.s,
        [x, z] = on_route(r.s),
        ahead = on_route(r.s + GUIDE.looks),
        to = [ahead[0] - x, ahead[1] - z],
        looked = wrap(yaw - r.heading) * (held ? 1 : exp(-CALMS * seconds)),
        // at the very end the way has no direction any more
        off = hypot(...to) > 0.06 ? wrap(yaw_of(to) - r.heading) : 0,
        turned =
          sign(off) * min(abs(off), min(GUIDE.turn, 5 * abs(off)) * seconds);
      r.heading += turned;
      const clear = min(1, max(0, (cos(off - turned) - 0.45) / 0.5)),
        wanted = min(
          GUIDE.speed * clear,
          sqrt(2 * GUIDE.stops * remains) + 0.03,
        );
      r.speed += max(
        -6 * seconds,
        min(GUIDE.starts * seconds, wanted - r.speed),
      );
      r.speed = max(0, r.speed);
      r.s = min(r.total, r.s + r.speed * seconds);
      const at = on_route(r.s),
        answer = {
          at,
          yaw: r.heading + looked,
          pitch: held
            ? pitch
            : pitch + (GUIDE.tilt - pitch) * (1 - exp(-CALMS * seconds)),
        };
      while (r.left.length > 1 && r.left[0].s <= r.s)
        r.from = r.left.shift().id;
      if (r.total - r.s < 0.004 && abs(off) < 0.02) {
        here = r.left.at(-1).id;
        route = null;
      }
      return answer;
    },
  };
}

/** Metres from the middle of a pedestal to where the docent's own hop ends (asset `movements/hop.json`), towards the centre. */
export const HOP = 0.975;
/**
 * Where a docent would come down from its pedestal, and how one looks it in the eyes from there. `place`: its pedestal's { code, x, z };
 * `above`: metres from the player's eyes up to its own.
 */
export function place_before({ code, x, y = 0, z }, above = 0) {
  const far = hypot(x, z),
    share = (far - HOP) / far;
  return {
    code,
    at: [x * share, z * share],
    y, // of the floor there
    face: [x, z],
    above,
    yaw: yaw_of([x, z]),
    pitch: atan2(above, HOP),
  };
}

/**
 * A walk (`RoomWalk.js`) with a guide: whoever walks with the keys or the controller leaves the ways, whoever chooses an arrow is
 * led. `step(input, seconds)`, `now()` and `again()` as of the walk; `arrows()`: those to be seen now; `go(arrow)`; `visit(docent)`; `met()`: with whom one speaks, until `part()` or
 * until one leaves; `going()`: to whom
 * one is on the way.
 */
export function create_guided_walk(walk, guide) {
  let lowers = true, // the view, after the drop, until one looks about
    nods = 0; // radians that one looked up and down by oneself in a conversation
  const again = () => {
    walk.again();
    guide.begin();
    lowers = true;
  };
  again();
  return {
    again,
    now: walk.now,
    step(input, seconds) {
      if (!walk.now().landed) return walk.step(input, seconds);
      if (input.forward || input.aside) guide.let_go();
      if (input.pitch || input.look_up || input.level) lowers = false;
      walk.step(input, seconds);
      const { at, yaw, pitch, feet } = walk.now(),
        next = guide.step({ yaw, pitch, held: input.held, feet }, seconds);
      const eyes = guide.eyes();
      nods = eyes ? nods + abs(input.pitch ?? 0) : 0;
      if (next) walk.put(next);
      else if (eyes && !input.held && nods < OWN) {
        // aside the carpet comes into the picture, with the arrows on it
        const to =
          abs(wrap(yaw - eyes.yaw)) > AWAY ? GUIDE.tilt - 0.1 : eyes.pitch;
        walk.put({
          at: [at[0], at[2]],
          yaw,
          pitch: pitch + (to - pitch) * (1 - exp(-2 * CALMS * seconds)),
        });
      } else if (lowers)
        walk.put({
          at: [at[0], at[2]],
          yaw,
          pitch: pitch + (GUIDE.tilt - pitch) * (1 - exp(-CALMS * seconds)),
        });
      return undefined;
    },
    arrows() {
      const { at, yaw, landed } = walk.now();
      return landed ? guide.arrows({ at: [at[0], at[2]], yaw }) : [];
    },
    go(arrow) {
      const { at, yaw } = walk.now();
      lowers = false;
      return guide.go(arrow, { at: [at[0], at[2]], yaw });
    },
    /** To a docent (`place_before`), once one has landed. */
    visit(meet) {
      const { at, yaw, landed } = walk.now();
      if (!landed || !meet || guide.met()) return false;
      lowers = false;
      return guide.visit(meet, { at: [at[0], at[2]], yaw });
    },
    met: guide.met,
    part: guide.part,
    going: guide.going,
  };
}
