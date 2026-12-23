import FractoColors from "@fracto/sdk/FractoColors.js";
import AppText from "../../../AppText.jsx";
import { LAYOUTS_TEXT } from "../../../text/GamesText.jsx";
import {
  aisle_islands,
  aisle_steps,
  emblem_position,
  emblem_shape,
  is_reflection,
  layout_view,
  plan_arc,
  plan_point,
  stands_on_axis,
  step_off_radius,
  tier_outer_radius,
} from "./LayoutGeometry.js";

const INK = "#222222";
const MUTED = "#555555";
const FILLED = "#dddddd";
const EMPTY = "#ffffff";
const PATH_FILL = "#f6e7c4";
const PATH_EDGE = "#b8a16a";
const WALL = "#444444";
const STEP_GAP = 4;

const text = (key) => AppText.get(LAYOUTS_TEXT[key]);

function Emblem({ layout, ring, emblem }) {
  const { x, y } = emblem_position(layout, ring, emblem);
  const fill = is_reflection(emblem) ? EMPTY : FILLED;
  const shape = emblem_shape(emblem);
  const from = plan_point(layout, ring.radius - 13, emblem.angle);
  const to = plan_point(layout, step_off_radius(ring), emblem.angle);
  return (
    <g>
      <title>
        {`${emblem.label} · ${emblem.name} · ${emblem.kind} · ${text("order")} ${emblem.order} · ${text("magnitude")} ${Number(emblem.magnitude).toPrecision(3)}`}
      </title>
      {!stands_on_axis(emblem) && (
        <line
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
          stroke={PATH_EDGE}
          strokeDasharray="2 3"
        />
      )}
      {shape === "circle" && (
        <circle cx={x} cy={y} r={11} fill={fill} stroke={INK} />
      )}
      {shape === "square" && (
        <rect
          x={x - 10}
          y={y - 10}
          width={20}
          height={20}
          fill={fill}
          stroke={INK}
        />
      )}
      {shape === "diamond" && (
        <polygon
          points={`${x},${y - 13} ${x + 13},${y} ${x},${y + 13} ${x - 13},${y}`}
          fill={fill}
          stroke={INK}
        />
      )}
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize={9} fill="#111111">
        {emblem.label.replace("'", "′")}
      </text>
    </g>
  );
}

// Tiers, outermost first so each lower tier is painted over the one above it; then the
// centre floor and the risers. A double line reads as a step.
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
          fill={`hsl(${hue}, 30%, ${Math.max(78, 99 - 4 * ring.tier)}%)`}
        />
      ))}
      <circle cx={center} cy={center} r={layout.plan.floor} fill={EMPTY} />
      {layout.rings.map((ring) => (
        <g key={ring.number}>
          <title>{`${text("tier")} ${ring.tier}`}</title>
          <circle
            cx={center}
            cy={center}
            r={ring.riser}
            fill="none"
            stroke="#777777"
          />
          <circle
            cx={center}
            cy={center}
            r={ring.riser + STEP_GAP}
            fill="none"
            stroke="#aaaaaa"
            strokeWidth={0.6}
          />
        </g>
      ))}
    </g>
  );
}

// The aisles along the axis, with the steps they climb: east from the doorway to the
// centre floor, and its match on the west from the outermost walking path. The west aisle
// widens round a pedestal that stands alone on the axis. Each outer ring has a walking
// path in front of its pedestals, joining both aisles on both sides.
function Paths({ layout }) {
  const { center } = layout_view(layout);
  const { plan } = layout;
  const half = plan.aisle / 2;
  const start = center + plan.floor;
  const end = plan_point(layout, plan.wall, plan.door.half_angle).x;
  return (
    <g>
      <rect
        x={start}
        y={center - half}
        width={end - start}
        height={plan.aisle}
        fill={PATH_FILL}
        stroke={PATH_EDGE}
        strokeDasharray="3 3"
      />
      {plan.west_aisle && (
        <rect
          x={center - plan.west_aisle}
          y={center - half}
          width={plan.west_aisle - plan.floor}
          height={plan.aisle}
          fill={PATH_FILL}
          stroke={PATH_EDGE}
          strokeDasharray="3 3"
        />
      )}
      {aisle_islands(layout).map((ring) => (
        <circle
          key={ring.number}
          cx={center - ring.radius}
          cy={center}
          r={plan.island}
          fill={PATH_FILL}
          stroke={PATH_EDGE}
          strokeDasharray="3 3"
        />
      ))}
      {aisle_steps(layout).flatMap(({ ring, side }) =>
        [0, STEP_GAP].map((offset) => (
          <line
            key={`${ring.number}:${side}:${offset}`}
            x1={center + side * (ring.riser + offset)}
            y1={center - half}
            x2={center + side * (ring.riser + offset)}
            y2={center + half}
            stroke="#777777"
          />
        )),
      )}
      {layout.rings.flatMap((ring) => {
        const path = ring.walkway;
        if (!path) return [];
        return [
          [path.from, path.to],
          [-path.to, -path.from],
        ].map(([from, to]) => {
          const d = plan_arc(layout, path.radius, from, to);
          return (
            <g key={`${ring.number}:${from}`}>
              <path
                d={d}
                fill="none"
                stroke={PATH_FILL}
                strokeWidth={path.width}
              />
              <path
                d={d}
                fill="none"
                stroke={PATH_EDGE}
                strokeDasharray="3 4"
              />
            </g>
          );
        });
      })}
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
      <text x={top.x + 10} y={top.y - 8} fill="#333333">
        {text("door")}
      </text>
      {plan.torches.map((torch) => {
        const { x, y } = plan_point(layout, plan.wall - 8, torch.angle);
        return (
          <g key={torch.number}>
            <title>{`${text("torch")} ${torch.number}`}</title>
            <circle
              cx={x}
              cy={y}
              r={5.5}
              fill={`hsl(${FractoColors.pattern_hue(torch.number)}, 80%, 55%)`}
              stroke={INK}
              strokeWidth={0.6}
            />
            <text
              x={x}
              y={y + 2.2}
              textAnchor="middle"
              fontSize={6}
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

function Ring({ layout, ring, hue }) {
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
        fontSize={13}
        fill={INK}
        stroke={EMPTY}
        strokeWidth={3}
        paintOrder="stroke"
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
        />
      ))}
    </g>
  );
}

/**
 * Plan view of one torch world's room, drawn from the sizes that come with its layout:
 * the tiers (one ring of pedestals on each, a step above the one inside it), the wall
 * with the doorway and arc of torches at the east, the aisle and walking paths, and the
 * transport disk at the centre. Ring colour is the world's pattern colour; kind is also
 * shown by shape, reflection by a white fill.
 */
export default function LayoutDiagram({ layout }) {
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
      <Paths layout={layout} />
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
        <Ring key={ring.number} layout={layout} ring={ring} hue={hue} />
      ))}
      <circle cx={center} cy={center} r={14} fill={EMPTY} stroke="#666666" />
      <text
        x={center}
        y={center + 30}
        textAnchor="middle"
        fontSize={10}
        fill={MUTED}
      >
        {text("disk")}
      </text>
    </svg>
  );
}

const SWATCH = 22;

// Key to the drawing, kept outside it so it stays the same size for every room.
export function LayoutLegend() {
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
        <>
          <line x1={8} y1={1} x2={8} y2={SWATCH - 1} stroke="#777777" />
          <line x1={12} y1={1} x2={12} y2={SWATCH - 1} stroke="#aaaaaa" />
        </>,
      ),
      "step",
    ],
    [
      swatch(
        <rect
          x={1}
          y={6}
          width={20}
          height={10}
          fill={PATH_FILL}
          stroke={PATH_EDGE}
          strokeDasharray="3 3"
        />,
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
