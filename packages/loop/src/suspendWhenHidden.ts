// Import Internal Dependencies
import type { GameLoop } from "./GameLoop.ts";

export function suspendWhenHidden(
  loop: GameLoop,
  target: Element,
  signal: AbortSignal
): void {
  let suspended = false;
  let intersecting = true;
  let sized = true;

  function follow(): void {
    const visible = intersecting && sized;
    if (!visible && loop.running) {
      loop.stop();
      suspended = true;
    }
    else if (visible && suspended) {
      suspended = false;
      loop.start();
    }
  }

  const intersection = new IntersectionObserver((entries) => {
    intersecting = entries.at(-1)?.isIntersecting === true;
    follow();
  });
  const size = new ResizeObserver((entries) => {
    const box = entries.at(-1)?.contentRect;
    sized = box !== undefined && box.width > 0 && box.height > 0;
    follow();
  });
  const unsubscribe = loop.subscribe("start", () => {
    suspended = false;
  });

  intersection.observe(target);
  size.observe(target);
  signal.addEventListener(
    "abort",
    () => {
      intersection.disconnect();
      size.disconnect();
      unsubscribe();
    },
    { once: true }
  );
}
