import styled from "styled-components";

export const PopulationWorkspace = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(420px, 1fr);
  grid-template-columns: 250px minmax(0, 1fr) 290px;
  gap: 1rem;
`;
export const PopulationList = styled.nav`
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  border-right: 1px solid #ccd4d6;
  padding-right: 0.5rem;
`;
/** The tree fills what is left and scrolls inside itself. */
export const PopulationTreePane = styled.div`
  flex: 1;
  min-height: 0;
  overflow: hidden;
  small {
    margin-left: 0.4rem;
    color: #56666b;
    font-weight: normal;
  }
`;
export const VerdictMark = styled.span`
  display: inline-block;
  width: 0.6rem;
  height: 0.6rem;
  margin-right: 0.35rem;
  border-radius: 50%;
  border: 1px solid #7a8a8f;
  background: ${({ $verdict }) =>
    ({ approved: "#3f8f5a", revise: "#d08a2e" })[$verdict] ?? "transparent"};
`;
export const PopulationStage = styled.div`
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;
export const PopulationToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  align-items: center;
`;
/** The steps of the script that plays, in order; the one under way stands out. */
export const PopulationSteps = styled.ol`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
  li + li::before {
    content: "\\2192";
    margin-right: 0.25rem;
    color: #56666b;
  }
  button {
    padding: 0.25rem 0.6rem;
    cursor: pointer;
  }
  button[aria-current="step"] {
    outline: 2px solid #487f9a;
    font-weight: 600;
  }
`;
export const PopulationCanvas = styled.div`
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
  > p {
    position: absolute;
    left: 0.75rem;
    bottom: 0.5rem;
    margin: 0;
    padding: 0.2rem 0.5rem;
    border-radius: 4px;
    background: rgb(255 255 255 / 80%);
  }
`;
export const PopulationPanel = styled.aside`
  min-height: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.4;
  h2 {
    margin: 0 0 0.25rem;
    font-size: 1.2rem;
  }
  summary {
    cursor: pointer;
    padding: 0.35rem 0;
    font-weight: 600;
  }
  label {
    display: block;
    margin: 0.4rem 0;
  }
  input[type="range"],
  textarea {
    display: block;
    width: 100%;
    box-sizing: border-box;
  }
  details > div {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.35rem;
    align-items: center;
  }
`;
/** Three tabs side by side in a narrow panel; each keeps its own place when it is left. */
export const PopulationTabs = styled.div`
  flex: 1;
  min-height: 0;
  margin-top: 0.6rem;
  display: flex;
  flex-direction: column;
  > div:first-child > * {
    padding: 0;
    font-size: 12px;
    letter-spacing: 0.5px;
  }
  button[role="tab"] {
    all: unset;
    padding: 2px 7px;
    cursor: pointer;
  }
  button[role="tab"]:focus-visible {
    outline: 2px solid #487f9a;
    outline-offset: -2px;
  }
`;
export const PopulationTab = styled.div`
  height: 100%;
  overflow: auto;
  box-sizing: border-box;
  padding: 0.5rem;
  &[hidden] {
    display: none;
  }
`;
export const ActList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  details > & {
    padding: 0 0 0.35rem 1rem;
  }
`;
/** Groups inside a group; no div, which in the panel is a row of a slider and its button. */
export const ActInner = styled.section`
  padding-left: 1rem;
`;
export const ActButton = styled.button`
  display: block;
  width: 100%;
  padding: 0.25rem 0.5rem;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  &:hover {
    background: #eef3f5;
  }
  &[aria-pressed="true"] {
    background: #dbe8ee;
    font-weight: 600;
  }
`;
export const PopulationActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.5rem 0;
  button {
    padding: 0.35rem 0.6rem;
    cursor: pointer;
  }
  button[aria-pressed="true"] {
    outline: 2px solid #487f9a;
  }
`;
