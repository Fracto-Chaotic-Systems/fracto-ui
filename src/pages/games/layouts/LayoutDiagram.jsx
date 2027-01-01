import FractoColors from "@fracto/sdk/FractoColors.js";
import AppText from "../../../AppText.jsx";
import { LAYOUTS_TEXT } from "../../../text/GamesText.jsx";
import {
  emblem_position,
  emblem_shape,
  is_reflection,
  layout_view,
  passage_angle,
  passage_sides,
  path_stairs,
  plan_arc,
  plan_point,
  ring_window,
  stands_on_axis,
  step_off_radius,
  tier_outer_radius,
} from "./LayoutGeometry.js";

const INK = "#222222";
const MUTED = "#555555";
const FILLED = "#dddddd";
const EMPTY = "#ffffff";
const WALL = "#444444";

const text = (key) => AppText.get(LAYOUTS_TEXT[key]);

function Emblem({ layout, ring, emblem, hue, on_emblem, selected }) {
  const { x, y } = emblem_position(layout, ring, emblem);
  const fill = is_reflection(emblem) ? EMPTY : FILLED;
  const shape = emblem_shape(emblem);
  // Markers and lettering are enlarged in the big rooms so they stay readable.
  const k = layout.plan.marker_scale;
  const from = plan_point(layout, ring.radius - 13 * k, emblem.angle);
  const to = plan_point(layout, step_off_radius(layout, ring), emblem.angle);
  const pick = on_emblem ? () => on_emblem(ring, emblem) : undefined;
  return (
    <g
      onClick={pick}
      onKeyDown={(event) => event.key === "Enter" && pick?.()}
      tabIndex={pick ? 0 : undefined}
      role={pick ? "button" : undefined}
      style={pick ? { cursor: "pointer" } : undefined}
    >
      <title>
        {`${emblem.code} · ${emblem.name} · ${emblem.kind} · ${text("order")} ${emblem.order} · ${text("magnitude")} ${Number(emblem.magnitude).toPrecision(3)}`}
      </title>
      {!stands_on_axis(emblem) && (
        <line
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          stroke={carpet_edge(hue)}
          strokeDasharray="2 3"
        />
      )}
      {selected && (
        <circle
          cx={x}
          cy={y}
          r={19 * k}
          fill="none"
          stroke={INK}
          strokeWidth={2}
          strokeDasharray="4 3"
        />
      )}
      {shape === "circle" && (
        <circle cx={x} cy={y} r={11 * k} fill={fill} stroke={INK} />
      )}
      {shape === "square" && (
        <rect
          x={x - 10 * k}
          y={y - 10 * k}
          width={20 * k}
          height={20 * k}
          fill={fill}
          stroke={INK}
        />
      )}
      {shape === "diamond" && (
        <polygon
          points={`${x},${y - 13 * k} ${x + 13 * k},${y} ${x},${y + 13 * k} ${x - 13 * k},${y}`}
          fill={fill}
          stroke={INK}
        />
      )}
      <text
        x={x}
        y={y + 3.5 * k}
        textAnchor="middle"
        fontSize={9 * k}
        fill="#111111"
      >
        {emblem.label}
      </text>
    </g>
  );
}

// The edge of each tier is the one step up to it: a line of medium weight, drawn over the west
// aisle's carpet, because that rises with the tier there. The way to the door is cut through the
// tiers, level with the centre floor: there the edges stop, and a line on either side is the side
// of the tiers, and the first step up to a walking path; the treads of its stairs are finer lines. The innermost ring has no edge: it stands on the floor, level with the carpet round
// the transport disk.
function TierEdges({ layout }) {
  const line = { fill: "none", stroke: "#555555", strokeWidth: 2.2 };
  return (
    <g>
      {layout.rings.slice(1).map((ring) => {
        const gap = passage_angle(layout, ring.riser);
        return (
          <path
            key={ring.number}
            d={plan_arc(layout, ring.riser, gap, 360 - gap)}
            {...line}
          >
            <title>{`${text("tier")} ${ring.tier} · ${ring.elevation_m} m`}</title>
          </path>
        );
      })}
      {passage_sides(layout).map(([from, to]) => (
        <line
          key={from.y}
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          {...line}
        />
      ))}
      {path_stairs(layout).map(({ number, side, lines, arc }) => (
        <g key={`${number} ${side}`} {...line} strokeWidth={1.4}>
          {lines.map(([from, to]) => (
            <line key={from.y} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          ))}
          <path d={plan_arc(layout, arc.radius, arc.from, arc.to)} />
        </g>
      ))}
    </g>
  );
}

// The carpet's colours, from the world's pattern hue.
const carpet_fill = (hue) => `hsl(${hue}, 60%, 78%)`;
const carpet_edge = (hue) => `hsl(${hue}, 55%, 42%)`;

// Tiers, outermost first so each lower tier is painted over the one above it; then the
// centre floor (the basin), which is carpet.
function Tiers({ layout, hue }) {
  const { center } = layout_view(layout);
  const tiers = layout.rings.map((ring, index) => ({ ring, index })).reverse();
  return (
    <g>
      {tiers.map(({ ring, index }) => (
        <circle
          key={ring.number}
          cx={center}
          cy={center}
          r={tier_outer_radius(layout, index)}
          fill={`hsl(0, 0%, ${Math.max(84, 99 - 3 * ring.tier)}%)`}
        />
      ))}
      {/* The basin round the transport disk is carpet. */}
      <circle
        cx={center}
        cy={center}
        r={layout.plan.floor}
        fill={carpet_fill(hue)}
      />
    </g>
  );
}

// One outer ring's carpeted walking path: it lies in front of the pedestals, runs to
// the edge of the tier, and joins both aisles on both sides.
function WalkingPath({ layout, ring, hue }) {
  const path = ring.walkway;
  if (!path) return null;
  return [
    [path.from, path.to],
    [-path.to, -path.from],
  ].map(([from, to]) => {
    const d = plan_arc(layout, path.radius, from, to);
    return (
      <g key={from}>
        <path
          d={d}
          fill="none"
          stroke={carpet_fill(hue)}
          strokeWidth={path.width}
        />
        {/* The line a docent keeps to: the middle of the path. */}
        <path
          d={d}
          fill="none"
          stroke={carpet_edge(hue)}
          strokeWidth={0.8}
          strokeDasharray="5 4"
        />
      </g>
    );
  });
}

// The carpet, in the world's colour: the walking paths, and the aisles along the axis: at the
// east from the doorway to the centre floor, on one level, and at the west from the outermost
// walking path, laid over the tier edges, stepping up with each tier. A pedestal that stands alone on the
// axis stands on the west aisle, which runs straight past it.
function Paths({ layout, hue }) {
  const { center } = layout_view(layout);
  const { plan } = layout;
  const start = center + plan.floor;
  const end = plan_point(layout, plan.wall, plan.door.half_angle).x;
  const fill = carpet_fill(hue);
  return (
    <g>
      {layout.rings.map((ring) => (
        <WalkingPath key={ring.number} layout={layout} ring={ring} hue={hue} />
      ))}
      <rect
        x={start}
        y={center - plan.aisle / 2}
        width={end - start}
        height={plan.aisle}
        fill={fill}
      />
      {plan.west_aisle && (
        <rect
          x={center - plan.west_aisle}
          y={center - plan.west_aisle_width / 2}
          width={plan.west_aisle - plan.floor}
          height={plan.west_aisle_width}
          fill={fill}
        />
      )}
    </g>
  );
}

// The wall, the doorway in it with its straight lintel, and the arc of torches, which
// follows the curved wall. A torch is told apart by its number as well as its colour.
function Wall({ layout }) {
  const { plan } = layout;
  const top = plan_point(layout, plan.wall, plan.door.half_angle);
  const bottom = plan_point(layout, plan.wall, -plan.door.half_angle);
  return (
    <g>
      <path
        d={plan_arc(
          layout,
          plan.wall,
          plan.door.half_angle,
          360 - plan.door.half_angle,
        )}
        fill="none"
        stroke={WALL}
        strokeWidth={5}
      />
      <line
        x1={top.x}
        y1={top.y}
        x2={bottom.x}
        y2={bottom.y}
        stroke={WALL}
        strokeWidth={2}
        strokeDasharray="7 3"
      />
      <text
        x={top.x + 10}
        y={top.y - 8}
        fill="#333333"
        fontSize={12 * plan.marker_scale}
      >
        <title>{`${plan.door.width_m} m × ${plan.door.height_m} m`}</title>
        {text("door")}
      </text>
      {plan.torches.map((torch) => {
        const k = plan.marker_scale;
        const { x, y } = plan_point(layout, plan.wall - 8 * k, torch.angle);
        return (
          <g key={torch.number}>
            <title>{`${text("torch")} ${torch.number}`}</title>
            <circle
              cx={x}
              cy={y}
              r={5.5 * k}
              fill={`hsl(${FractoColors.pattern_hue(torch.number)}, 80%, 55%)`}
              stroke={INK}
              strokeWidth={0.6}
            />
            <text
              x={x}
              y={y + 2.2 * k}
              textAnchor="middle"
              fontSize={6 * k}
              fill="#111111"
            >
              {torch.number}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Ring({ layout, ring, hue, on_ring, on_emblem, selected_label }) {
  const { center } = layout_view(layout);
  const pairs = ring.emblems.filter((emblem) => emblem.side !== "axis");
  const nearest = pairs.length
    ? Math.min(...pairs.map((emblem) => Math.abs(emblem.angle)))
    : 48;
  const label = plan_point(layout, ring.radius, nearest / 2);
  return (
    <g>
      <circle
        cx={center}
        cy={center}
        r={ring.radius}
        fill="none"
        stroke={`hsl(${hue}, 55%, 45%)`}
        strokeWidth={1.2}
        strokeDasharray="2 4"
      />
      <text
        x={label.x}
        y={label.y + 4}
        textAnchor="middle"
        fontWeight="bold"
        fontSize={13 * layout.plan.marker_scale}
        fill={INK}
        stroke={EMPTY}
        strokeWidth={3}
        paintOrder="stroke"
        onClick={on_ring ? () => on_ring(ring) : undefined}
        style={on_ring ? { cursor: "pointer" } : undefined}
      >
        <title>{`${text("tier")} ${ring.tier}`}</title>
        {ring.number}
      </text>
      {ring.emblems.map((emblem) => (
        <Emblem
          key={emblem.label}
          layout={layout}
          ring={ring}
          emblem={emblem}
          hue={hue}
          on_emblem={on_emblem}
          selected={emblem.label === selected_label}
        />
      ))}
    </g>
  );
}

/**
 * Plan view of one torch world's room, drawn from the sizes that come with its layout:
 * the tiers (one ring of pedestals on each; the first is the floor, every further one a step up), the wall
 * with the doorway and arc of torches at the east, the aisle and walking paths, and the
 * transport disk at the centre. Ring colour is the world's pattern colour; kind is also
 * shown by shape, reflection by a white fill.
 */
export default function LayoutDiagram({ layout, on_ring, on_emblem }) {
  const { size, center } = layout_view(layout);
  const hue = FractoColors.pattern_hue(layout.world);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${text("diagram")}: ${text("world")} ${layout.world}`}
      fontFamily="sans-serif"
      fontSize={12}
      style={{ width: "100%", height: "100%", background: "#ffffff" }}
    >
      <Tiers layout={layout} hue={hue} />
      <Paths layout={layout} hue={hue} />
      <TierEdges layout={layout} />
      <line
        x1={4}
        y1={center}
        x2={size - 4}
        y2={center}
        stroke="#999999"
        strokeDasharray="6 5"
      />
      <Wall layout={layout} />
      {layout.rings.map((ring) => (
        <Ring
          key={ring.number}
          layout={layout}
          ring={ring}
          hue={hue}
          on_ring={on_ring}
          on_emblem={on_emblem}
        />
      ))}
      <circle
        cx={center}
        cy={center}
        r={layout.plan.disk}
        fill={EMPTY}
        stroke="#666666"
      />
      <text
        x={center}
        y={center + layout.plan.disk + 14 * layout.plan.marker_scale}
        textAnchor="middle"
        fontSize={10 * layout.plan.marker_scale}
        fill={MUTED}
      >
        {text("disk")}
      </text>
    </svg>
  );
}

/**
 * One ring alone: its pedestals on their circle, the axis, and (an outer ring) the
 * walking path in front of them. No wall, doorway or transport disk.
 */
export function RingDiagram({ layout, ring, on_emblem, selected_label }) {
  const { center } = layout_view(layout);
  const [left, top, size] = ring_window(layout, ring);
  const hue = FractoColors.pattern_hue(layout.world);
  return (
    <svg
      viewBox={`${left} ${top} ${size} ${size}`}
      role="img"
      aria-label={`${text("ring_diagram")}: ${text("world")} ${ring.number}`}
      fontFamily="sans-serif"
      fontSize={12}
      style={{ width: "100%", height: "100%", background: "#ffffff" }}
    >
      <WalkingPath layout={layout} ring={ring} hue={hue} />
      <line
        x1={left + 4}
        y1={center}
        x2={left + size - 4}
        y2={center}
        stroke="#999999"
        strokeDasharray="6 5"
      />
      <Ring
        layout={layout}
        ring={ring}
        hue={hue}
        on_emblem={on_emblem}
        selected_label={selected_label}
      />
    </svg>
  );
}

const SWATCH = 22;

// Key to the drawing, kept outside it so it stays the same size for every room.
export function LayoutLegend({ hue = 0 }) {
  const half = SWATCH / 2;
  const swatch = (children) => (
    <svg width={SWATCH} height={SWATCH} aria-hidden="true">
      {children}
    </svg>
  );
  const entries = [
    [
      swatch(<circle cx={half} cy={half} r={9} fill={FILLED} stroke={INK} />),
      "node",
    ],
    [
      swatch(
        <polygon
          points={`${half},1 ${SWATCH - 1},${half} ${half},${SWATCH - 1} 1,${half}`}
          fill={FILLED}
          stroke={INK}
        />,
      ),
      "freeform",
    ],
    [
      swatch(
        <rect x={2} y={2} width={18} height={18} fill={FILLED} stroke={INK} />,
      ),
      "inline",
    ],
    [
      swatch(<circle cx={half} cy={half} r={9} fill={EMPTY} stroke={INK} />),
      "reflection",
    ],
    [
      swatch(
        <line
          x1={half}
          y1={1}
          x2={half}
          y2={SWATCH - 1}
          stroke="#555555"
          strokeWidth={2.2}
        />,
      ),
      "step",
    ],
    [
      swatch(
        <rect x={1} y={6} width={20} height={10} fill={carpet_fill(hue)} />,
      ),
      "paths",
    ],
    [
      swatch(
        <line
          x1={1}
          y1={half}
          x2={SWATCH - 1}
          y2={half}
          stroke={WALL}
          strokeWidth={5}
        />,
      ),
      "wall",
    ],
    [
      swatch(
        <line
          x1={1}
          y1={half}
          x2={SWATCH - 1}
          y2={half}
          stroke={WALL}
          strokeWidth={2}
          strokeDasharray="7 3"
        />,
      ),
      "lintel",
    ],
    [
      swatch(
        <circle
          cx={half}
          cy={half}
          r={5.5}
          fill="hsl(0, 80%, 55%)"
          stroke={INK}
        />,
      ),
      "torches",
    ],
  ];
  return entries.map(([mark, key]) => (
    <span key={key}>
      {mark}
      {text(key)}
    </span>
  ));
}
