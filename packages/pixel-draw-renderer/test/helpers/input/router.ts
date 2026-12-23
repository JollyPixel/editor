// Import Internal Dependencies
import { InteractionRouter } from "#src/input/InteractionRouter.ts";
import { InteractionMode } from "#src/input/modes/InteractionMode.ts";
import type { Mode, Vec2 } from "#src/types.ts";

// CONSTANTS
const kHooks = [
  "onEnter",
  "onExit",
  "onPointerDown",
  "onPointerMove",
  "onPointerUp",
  "onHover",
  "onCursorMove",
  "onMouseUp",
  "onLineHeldChange",
  "onSnapBypassHeldChange",
  "onPickHeldChange",
  "onBlur",
  "onCtrlWheel",
  "onSelectAll",
  "onDelete",
  "onRotate",
  "onFlipHorizontal",
  "onFlipVertical"
] as const;

class FakeMode extends InteractionMode {
  readonly id: Mode;
  readonly writesPixels: boolean;
  readonly pansOnPrimary: boolean;
  readonly calls: unknown[][] = [];
  handled = true;

  constructor(
    id: Mode,
    writesPixels = false,
    pansOnPrimary = false
  ) {
    super();
    this.id = id;
    this.writesPixels = writesPixels;
    this.pansOnPrimary = pansOnPrimary;
    for (const hook of kHooks) {
      Object.assign(this, {
        [hook]: (...args: unknown[]) => {
          this.calls.push([hook, ...args]);

          return this.handled;
        }
      });
    }
  }

  cursor(): string {
    return `${this.id}-cursor`;
  }

  takeCalls(): unknown[][] {
    return this.calls.splice(0);
  }
}

export function createRouter() {
  const paint = new FakeMode("paint", true);
  const fill = new FakeMode("fill", true);
  const select = new FakeMode("select");
  const move = new FakeMode("move", false, true);
  const cursors: string[] = [];
  const modeChanges: [Mode, Mode][] = [];
  const router = new InteractionRouter({
    modes: [paint, fill, select, move],
    defaultMode: "paint",
    setCursor: (cursor) => cursors.push(cursor),
    onModeChange: (mode, previous) => modeChanges.push([mode, previous])
  });

  return { router, paint, select, cursors, modeChanges };
}

export function pointerAt(
  x: number,
  y: number,
  boundedTexture: Vec2 | null = { x, y }
) {
  return {
    canvas: { x: x * 10, y: y * 10 },
    texture: { x, y },
    boundedTexture
  };
}
