import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import React from "react";

const read = (name) =>
  readFileSync(new URL("../src/" + name, import.meta.url), "utf8");

test("server tabs open on general, support keyboard navigation and retain visited panels", () => {
  const source = read("pages/admin/AdminServerTabs.jsx")
    .replace(/^import .*;\r?\n/gm, "")
    .replace("export default function", "function");
  const labels = runInNewContext(
    read("text/AdminText.jsx").replace(/^export /gm, "") + ";SERVER_TAB_TEXT",
  );
  const state = [];
  let index;
  const Tabs = runInNewContext(
    transformSync(source, { loader: "jsx" }).code + ";AdminServerTabs",
    {
      React,
      styled: { div: () => "div" },
      SERVER_TAB_TEXT: labels,
      useId: () => "server",
      useState(initial) {
        const i = index++;
        state[i] ??= initial;
        return [
          state[i],
          (update) => {
            state[i] = typeof update === "function" ? update(state[i]) : update;
          },
        ];
      },
    },
  );
  let telemetryActive;
  const panels = Object.fromEntries(
    Object.keys(labels).map((key) => [key, key + " content"]),
  );
  panels.telemetry = ({ active }) => {
    telemetryActive = active;
    return "telemetry content";
  };
  const render = () => {
    index = 0;
    const [bar, content] = Tabs({ name: "lab", panels }).props.children;
    const buttons = Array.from(bar.props.children, (child) => child.props);
    assert.deepEqual(
      buttons.map((b) => b.children),
      [
        "general",
        "config",
        "meshes",
        "database",
        "instruments",
        "clients",
        "telemetry",
      ],
    );
    assert.equal(content.filter((child) => !child.props.hidden).length, 1);
    for (const [i, b] of buttons.entries()) {
      assert.equal(b["aria-controls"], content[i].props.id);
      assert.equal(b["aria-selected"], !content[i].props.hidden);
      assert.equal(content[i].props["aria-labelledby"], b.id);
    }
    return { buttons, content };
  };
  let view = render();
  assert.equal(view.content[0].props.children, "general content");
  assert.equal(React.Children.count(view.content[2].props.children), 0);
  view.buttons[2].onClick();
  view = render();
  assert.equal(view.content[2].props.children, "meshes content");
  let focus;
  const children = view.buttons.map((_, i) => ({
    focus: () => {
      focus = i;
    },
  }));
  view.buttons[2].onKeyDown({
    key: "End",
    preventDefault() {},
    currentTarget: { parentElement: { children } },
  });
  view = render();
  assert.equal(focus, 6);
  assert.equal(view.buttons[6].tabIndex, 0);
  assert.equal(view.content[2].props.hidden, true);
  assert.equal(view.content[2].props.children, "meshes content");
});

test("inference availability is separate from server readiness", () => {
  const label = runInNewContext(
    read("text/AdminText.jsx").replace(/^export /gm, "") +
      ";inference_status_text",
  );
  assert.equal(label(), "AI inference: not reported");
  assert.equal(
    label({ policy: "optional", state: "model_missing" }),
    "AI inference: model missing (optional)",
  );
  assert.equal(label({ policy: "disabled" }), "AI inference: disabled");
  assert.equal(
    label({ policy: "required", state: "ready" }),
    "AI inference: ready (required)",
  );
});
