import { useEffect, useState, type RefObject } from 'react';

/** The element's content width, kept current as it resizes. 0 until mounted. */
export function useWidth<T extends HTMLElement>(ref: RefObject<T | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}
