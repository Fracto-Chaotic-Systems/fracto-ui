import styled from "styled-components";

/** What stands in a settings drawer (SettingsDrawer.jsx): sections that open, switches and sliders. */
export const SettingsSection = styled.details`
  --section-label-indent: 1.25rem;
  margin-top: 0.5rem;
  border-bottom: 1px solid #cccccc;

  > summary {
    position: relative;
    padding: 0.5rem 0 0.5rem var(--section-label-indent);
    list-style: none;
    cursor: pointer;
    font-weight: bold;

    &::-webkit-details-marker {
      display: none;
    }

    &::before {
      content: "";
      position: absolute;
      left: 0.25rem;
      top: 50%;
      width: 0.375rem;
      height: 0.375rem;
      border-right: 2px solid currentColor;
      border-bottom: 2px solid currentColor;
      transform: translateY(-50%) rotate(-45deg);
    }
  }

  &[open] > summary::before {
    transform: translateY(-50%) rotate(45deg);
  }
`;

export const ToggleItem = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0 0.25rem var(--section-label-indent);
  cursor: pointer;

  > select {
    padding: 0.375rem 0.5rem;
  }
`;
export const SliderItem = styled(ToggleItem)`
  flex-wrap: nowrap;
  white-space: nowrap;
  > output {
    margin-left: auto;
    flex-shrink: 0;
    min-width: 2.5em;
    text-align: right;
  }
  > input {
    flex: 0 1 7rem;
    width: 7rem;
    min-width: 0;
    margin: 0;
  }
`;
