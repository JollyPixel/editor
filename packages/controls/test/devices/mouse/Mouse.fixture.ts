// Import Third-party Dependencies
import { Window } from "happy-dom";

// Import Internal Dependencies
import {
  Mouse,
  type LegacyWheelEvent
} from "../../../src/index.ts";
import { CanvasAdapter } from "../../mocks/canvas.ts";
import { DocumentAdapter } from "../../mocks/document.ts";

// CONSTANTS
const kWindow = new Window();

export type WheelEventData = Partial<LegacyWheelEvent>;

export class MouseCanvasAdapter extends CanvasAdapter {
  dispatchMouseEvent(
    type: "mousedown" | "mouseup" | "mousemove" | "dblclick",
    eventData: Partial<MouseEvent> = {}
  ) {
    const { clientX = 0, clientY = 0 } = eventData;

    return this.#dispatchCancelable(type, {
      target: this,
      button: 0,
      clientX,
      clientY,
      movementX: 0,
      movementY: 0,
      offsetX: clientX - this.rect.left,
      offsetY: clientY - this.rect.top,
      ...eventData
    });
  }

  dispatchWheelEvent(
    eventData: WheelEventData
  ) {
    return this.#dispatchCancelable("wheel", {
      deltaX: 0,
      deltaMode: 0,
      ctrlKey: false,
      shiftKey: false,
      timeStamp: 0,
      ...eventData
    });
  }

  #dispatchCancelable(
    type: string,
    properties: object
  ) {
    const event = new kWindow.Event(type, { cancelable: true });
    for (const [name, value] of Object.entries(properties)) {
      Object.defineProperty(event, name, { value });
    }
    this.dispatch(type, event);

    return event;
  }
}

export function createConnectedMouseFixture() {
  const canvas = new MouseCanvasAdapter();
  const documentAdapter = new DocumentAdapter();
  const mouse = new Mouse({ canvas, documentAdapter });
  mouse.connect();

  return {
    mouse,
    canvas,
    documentAdapter,
    changePointerLock(element: unknown) {
      documentAdapter.pointerLockElement = element;
      documentAdapter.dispatch("pointerlockchange", {});
    }
  };
}
