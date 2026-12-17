import { useId, useState } from "react";
import styled from "styled-components";
import { SERVER_TAB_TEXT } from "../../text/AdminText.jsx";

const Bar = styled.div`
  display: flex;
  gap: 0.25rem;
  overflow-x: auto;
  border-bottom: 1px solid #b8c7d5;
  margin: 0.5rem 0 1rem;
  button {
    flex: none;
    background: transparent;
    border: 0;
    border-bottom: 3px solid transparent;
    color: #45596c;
    font: inherit;
    padding: 0.65rem 0.9rem;
    cursor: pointer;
  }
  button:hover,
  button[aria-selected="true"] {
    background: #edf4fb;
    color: #164777;
  }
  button[aria-selected="true"] {
    border-bottom-color: currentColor;
  }
  button:focus-visible {
    outline: 2px solid #164777;
    outline-offset: -3px;
  }
`;

export default function AdminServerTabs({ name, panels }) {
  const id = useId();
  const initial =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("telemetryTrace")
      ? "telemetry"
      : "general";
  const [active, setActive] = useState(initial);
  const [visited, setVisited] = useState({ [initial]: true });
  const tabs = Object.keys(SERVER_TAB_TEXT);
  const select = (key) => {
    setActive(key);
    setVisited((previous) => ({ ...previous, [key]: true }));
  };
  const navigate = (event, index) => {
    const last = tabs.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    select(tabs[next]);
    event.currentTarget.parentElement.children[next].focus();
  };
  return (
    <>
      <Bar role="tablist" aria-label={name}>
        {tabs.map((key, i) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={id + "-tab-" + key}
            aria-selected={active === key}
            aria-controls={id + "-panel-" + key}
            tabIndex={active === key ? 0 : -1}
            onClick={() => select(key)}
            onKeyDown={(event) => navigate(event, i)}
          >
            {SERVER_TAB_TEXT[key]}
          </button>
        ))}
      </Bar>
      {tabs.map((key) => (
        <div
          key={key}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={id + "-tab-" + key}
          id={id + "-panel-" + key}
          hidden={active !== key}
        >
          {visited[key] &&
            (typeof panels[key] === "function"
              ? panels[key]({ active: active === key })
              : panels[key])}
        </div>
      ))}
    </>
  );
}
