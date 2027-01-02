import { useEffect, useLayoutEffect, useRef, useState } from "react";
import AppSettings from "../../../AppSettings.jsx";
import { remembered } from "./Workplace.js";

/** What was kept under a key of the settings, once. */
export const useRemembered = (key, usual) =>
  useState(() => remembered(AppSettings.get(key), usual))[0];

/**
 * Keeps how one works somewhere, so that a refresh comes back to it. `ready`: from when on there is something to keep; before, what was kept
 * stays. `scrolls`: { name: ref } of what is scrolled, brought back to `scrolled`, { name: pixels }, as soon as it is ready.
 */
export function useWorkplace(key, values, { ready, scrolls, scrolled }) {
  const text = JSON.stringify(values),
    boxes = useRef(scrolls),
    back = useRef(scrolled);
  useLayoutEffect(() => {
    if (!ready || !back.current) return;
    for (const [name, { current }] of Object.entries(boxes.current))
      if (current) current.scrollTop = back.current[name] ?? 0;
    back.current = null;
  }, [ready]);
  useEffect(() => {
    if (!ready) return undefined;
    const keep = () =>
      AppSettings.on_settings_changed({
        [key]: {
          ...JSON.parse(text),
          scrolled: Object.fromEntries(
            Object.entries(boxes.current).map(([name, { current }]) => [
              name,
              Math.round(current?.scrollTop ?? 0),
            ]),
          ),
        },
      });
    keep();
    // where it was scrolled to is asked for only when one leaves, or looks away
    window.addEventListener("pagehide", keep);
    document.addEventListener("visibilitychange", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      document.removeEventListener("visibilitychange", keep);
    };
  }, [key, text, ready]);
}
