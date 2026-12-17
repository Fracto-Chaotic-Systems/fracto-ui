import styled from "styled-components";
export const TelemetryPanel = styled.div`
  color: #253b4d;
  font-size: 0.9rem;
  h3 {
    margin: 0.7rem 0;
  }
  p {
    line-height: 1.5;
  }
  button,
  input,
  select {
    font: inherit;
  }
  button {
    border: 1px solid #9baebf;
    background: #fff;
    color: #164777;
    border-radius: 3px;
    padding: 0.35rem 0.65rem;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid #14756e;
    outline-offset: 2px;
  }
  input[type="text"] {
    min-width: 16rem;
    padding: 0.4rem;
    border: 1px solid #9baebf;
  }
  .telemetry-toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.7rem;
    margin: 0.6rem 0;
  }
  .telemetry-note {
    color: #51667a;
    font-size: 0.8rem;
  }
  .telemetry-status {
    padding: 0.6rem;
    background: #edf4fb;
    border-left: 3px solid #4276a5;
  }
  .telemetry-warning {
    padding: 0.55rem;
    background: #fff1d5;
    border-left: 3px solid #af7816;
  }
  .telemetry-graph {
    height: 610px;
    min-height: 350px;
    border: 1px solid #b7c9d8;
    background: #fbfcfe;
  }
  .telemetry-expanded {
    position: fixed;
    inset: 18px;
    z-index: 10000;
    background: #fff;
    padding: 16px;
    overflow: auto;
    box-shadow: 0 4px 30px #263c5766;
  }
  .telemetry-expanded .telemetry-graph {
    height: calc(100vh - 210px);
  }
  .telemetry-entity {
    background: white;
    border: 1px solid #839bad;
    border-left: 4px solid #3c718c;
    padding: 12px;
    min-height: 90px;
    border-radius: 3px;
  }
  .telemetry-entity.selected {
    outline: 3px solid #14756e;
  }
  .telemetry-entity.failed {
    border-left-color: #b43434;
  }
  .telemetry-entity > small,
  .telemetry-entity > strong,
  .telemetry-entity > span {
    display: block;
    line-height: 1.5;
  }
  .telemetry-entity > small {
    color: #637888;
    font-size: 11px;
    text-transform: uppercase;
  }
  .telemetry-entity > strong {
    font-size: 15px;
    margin: 3px 0;
  }
  .telemetry-entity > span {
    font-size: 11px;
  }
  .telemetry-inspector {
    padding: 0.8rem;
    margin-top: 1rem;
    border: 1px solid #b7c9d8;
    background: #f7f9fc;
  }
  .telemetry-scroll {
    overflow: auto;
    max-height: 420px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }
  th,
  td {
    padding: 0.45rem;
    border-bottom: 1px solid #d9e2eb;
    vertical-align: top;
    font-size: 0.8rem;
  }
  td code {
    font-size: 0.7rem;
    overflow-wrap: anywhere;
  }
  .telemetry-error {
    background: #fff0ee;
  }
  .telemetry-span {
    border-left: 3px solid #9fb4c5;
    padding-left: 0.6rem;
    margin: 0.7rem 0;
  }
  .telemetry-entity-list {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    list-style: none;
    padding: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .react-flow__edge-path {
      animation: none !important;
    }
  }
  @media (max-width: 700px) {
    .telemetry-graph {
      height: 450px;
    }
  }
`;
