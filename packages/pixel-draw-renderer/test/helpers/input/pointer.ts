// Import Internal Dependencies
import type {
  InputActions,
  PointerPosition
} from "#src/input/InputActions.ts";
import { PointerController } from "#src/input/PointerController.ts";
import type { WindowLike } from "#src/input/WindowLike.ts";
import { Viewport } from "#src/rendering/Viewport.ts";
import { makeCanvas } from "../dom.ts";

export interface PointerSetupOptions extends Pick<
  Partial<InputActions>,
  "pansOnPrimary" | "edgePans"
> {
  zoom?: number;
  tracksDrags?: boolean;
  handlesCtrlWheel?: boolean;
}

export function createPointerSetup(
  options: PointerSetupOptions = {}
) {
  const canvas = makeCanvas();
  const inputWindow = document.createElement("div");
  inputWindow.append(canvas);
  const viewport = new Viewport({
    textureSize: { x: 16, y: 16 },
    zoom: options.zoom ?? 4
  });
  viewport.updateCanvasSize(200, 200);
  viewport.centerTexture();

  const calls: string[] = [];
  const hovers: (PointerPosition | null)[] = [];
  const actions: InputActions = {
    pansOnPrimary: options.pansOnPrimary ?? false,
    edgePans: options.edgePans ?? false,
    onPointerDown: (slot, { texture }, ctrlKey) => {
      calls.push(`down ${slot} ${texture.x},${texture.y}${ctrlKey ? " ctrl" : ""}`);

      return options.tracksDrags ?? true;
    },
    onPointerMove: (slot, { texture }) => {
      calls.push(`move ${slot} ${texture.x},${texture.y}`);
    },
    onPointerUp: (slot) => {
      calls.push(`up ${slot}`);
    },
    onCtrlWheel: (delta) => {
      calls.push(`ctrl-wheel ${delta}`);

      return options.handlesCtrlWheel ?? false;
    },
    onPanStart: () => {
      calls.push("pan-start");
    },
    onPanEnd: () => {
      calls.push("pan-end");
    },
    onHover: (position) => {
      hovers.push(position);
    },
    onMouseUp: () => {
      calls.push("mouse-up");
    },
    onBlur: () => {
      calls.push("blur");
    }
  };
  const controller = new PointerController({
    canvas,
    viewport,
    actions,
    window: inputWindow as WindowLike
  });

  return {
    canvas,
    inputWindow,
    viewport,
    actions,
    controller,
    calls,
    hovers,
    send(
      type: string,
      clientX = 100,
      init: MouseEventInit = {},
      target: Element = canvas
    ): MouseEvent {
      const event = new MouseEvent(type, {
        button: 0,
        buttons: type === "mouseup" ? 0 : 1,
        clientX,
        clientY: 100,
        bubbles: true,
        cancelable: true,
        ...init
      });
      target.dispatchEvent(event);

      return event;
    }
  };
}
