import { useCallback, useEffect, useState } from "react";

/**
 * Whether the element of `ref` fills the screen, and how to change that: { full, supported, failed,
 * toggle }. The browser decides: it asks for a click first, and Escape always leads back.
 */
export default function useFullScreen(ref) {
  const [full, set_full] = useState(false),
    [failed, set_failed] = useState(false);
  useEffect(() => {
    const element = ref.current;
    const changed = () =>
      set_full(!!element && document.fullscreenElement === element);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (element && document.fullscreenElement === element)
        document.exitFullscreen().catch(() => {});
    };
  }, [ref]);
  const toggle = useCallback(async () => {
    set_failed(false);
    try {
      if (document.fullscreenElement === ref.current)
        await document.exitFullscreen();
      else await ref.current.requestFullscreen();
    } catch {
      set_failed(true);
    }
  }, [ref]);
  return { full, supported: !!document.fullscreenEnabled, failed, toggle };
}
