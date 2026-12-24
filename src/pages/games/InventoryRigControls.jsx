import { useState } from "react";
import AppText from "../../AppText.jsx";
import { INVENTORY_TEXT } from "../../text/GamesText.jsx";
import { PreviewRange } from "./InventoryPreviewControls.jsx";
import { face_regions, joint_parts, rig_label } from "./RigGroups.js";

const text = (key) => AppText.get(INVENTORY_TEXT[key]);
const JOINT_AXES = ["rig_forward", "rig_turn", "rig_side"];
const used = (names, weights) => names.filter((name) => weights[name] > 0);

/**
 * Face-shape sliders in collapsible regions. Regions in use start open, or all
 * of them when there are only one or two. Remount (key) for another subject.
 */
export function FaceShapeControls({
  names,
  weights,
  on_change,
  disabled = false,
}) {
  const regions = face_regions(names);
  const [open, set_open] = useState(() =>
    Object.fromEntries(
      regions.map((group) => [
        group.region,
        regions.length <= 2 || used(group.names, weights).length > 0,
      ]),
    ),
  );
  return regions.map((group) => {
    const count = used(group.names, weights).length;
    return (
      <details
        key={group.region}
        open={!!open[group.region]}
        onToggle={(event) => {
          const value = event.currentTarget.open;
          set_open((current) => ({ ...current, [group.region]: value }));
        }}
      >
        <summary>
          {text(`region_${group.region}`)}
          {count > 0 && ` ${text("rig_in_use").replace("{count}", count)}`}
        </summary>
        {open[group.region] &&
          group.names.map((name) => (
            <PreviewRange
              key={name}
              label={name}
              value={Math.round((weights[name] ?? 0) * 100) / 100}
              min={0}
              max={1}
              step={0.01}
              disabled={disabled}
              on_change={(value) => on_change(name, value)}
            />
          ))}
      </details>
    );
  });
}

/** One joint at a time: body part, joint, then three angles. */
function JointControls({ joints, values, on_change }) {
  const parts = joint_parts(joints);
  const [part, set_part] = useState(
    () => (parts.find((group) => group.part === "head") ?? parts[0]).part,
  );
  const names = parts.find((group) => group.part === part).names;
  const [chosen, set_chosen] = useState(null);
  const joint = names.includes(chosen) ? chosen : names[0];
  const angles = values[joint] ?? [0, 0, 0];
  const posed = (name) => values[name]?.some(Boolean);
  const mark = (label, on) => (on ? `${label} •` : label);
  return (
    <>
      <label>
        {text("rig_part")}{" "}
        <select value={part} onChange={(event) => set_part(event.target.value)}>
          {parts.map((group) => (
            <option key={group.part} value={group.part}>
              {mark(text(`part_${group.part}`), group.names.some(posed))}
            </option>
          ))}
        </select>
      </label>
      <label>
        {text("rig_joint")}{" "}
        <select
          value={joint}
          onChange={(event) => set_chosen(event.target.value)}
        >
          {names.map((name) => (
            <option key={name} value={name}>
              {mark(rig_label(name), posed(name))}
            </option>
          ))}
        </select>
      </label>
      {JOINT_AXES.map((key, axis) => (
        <PreviewRange
          key={key}
          label={text(key)}
          value={angles[axis]}
          min={-90}
          max={90}
          step={1}
          suffix="°"
          on_change={(value) =>
            on_change(
              joint,
              angles.map((angle, index) => (index === axis ? value : angle)),
            )
          }
        />
      ))}
    </>
  );
}

/**
 * Right-panel controls for a character's rig: clip, close-up, face shapes,
 * other movements the model carries (hair, for example) and joint angles.
 * Only what the model actually has is shown. View state, never saved.
 */
export default function InventoryRigControls({ rig, clips, options, on_change }) {
  const { shapes, joints } = options;
  const set_shape = (name, value) =>
    on_change({ shapes: { ...shapes, [name]: value } });
  const moved =
    Object.values(shapes).some(Boolean) ||
    Object.values(joints).some((angles) => angles.some(Boolean));
  return (
    <>
      {clips.length > 0 && (
        <label>
          {text("rig_clip")}{" "}
          <select
            value={options.clip === null ? "" : (options.clip ?? clips[0])}
            onChange={(event) =>
              on_change({ clip: event.target.value || null })
            }
          >
            <option value="">{text("rig_rest")}</option>
            {clips.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {rig.head && (
        <label>
          {text("rig_view")}{" "}
          <select
            value={options.view}
            onChange={(event) => on_change({ view: event.target.value })}
          >
            <option value="whole">{text("rig_view_whole")}</option>
            <option value="head">{text("rig_view_head")}</option>
          </select>
        </label>
      )}
      {rig.movements.length > 0 && (
        <fieldset>
          <legend>{text("rig_movements")}</legend>
          {rig.movements.map((name) => (
            <PreviewRange
              key={name}
              label={rig_label(name)}
              value={shapes[name] ?? 0}
              min={0}
              max={1}
              step={0.01}
              on_change={(value) => set_shape(name, value)}
            />
          ))}
        </fieldset>
      )}
      {rig.face.length > 0 && (
        <fieldset>
          <legend>{text("expression_weights")}</legend>
          <FaceShapeControls
            names={rig.face}
            weights={shapes}
            on_change={set_shape}
          />
        </fieldset>
      )}
      {rig.joints.length > 0 && (
        <fieldset>
          <legend>{text("rig_pose")}</legend>
          <JointControls
            joints={rig.joints}
            values={joints}
            on_change={(name, angles) =>
              on_change({ joints: { ...joints, [name]: angles } })
            }
          />
        </fieldset>
      )}
      <button
        disabled={!moved}
        onClick={() => on_change({ shapes: {}, joints: {} })}
      >
        {text("rig_reset")}
      </button>
    </>
  );
}
