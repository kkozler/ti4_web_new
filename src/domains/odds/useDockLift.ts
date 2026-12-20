import { useLayoutEffect, type RefObject } from "react";

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * Keeps a block docked to the bottom of the scroll area (`position: sticky;
 * bottom: var(--dock-lift)`) above the bottom of the screen. The tab's scroll
 * area can reach past the bottom of a phone's screen, where a plain
 * `bottom: 0` would dock the block out of sight; the lift is how far it
 * reaches past.
 */
export function useDockLift(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const container = scrollParent(element);
    if (!container) return;
    const measure = () => {
      const screenBottom = window.visualViewport?.height ?? window.innerHeight;
      const past = container.getBoundingClientRect().bottom - screenBottom;
      element.style.setProperty("--dock-lift", `${Math.max(0, past)}px`);
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    window.visualViewport?.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [ref]);
}
