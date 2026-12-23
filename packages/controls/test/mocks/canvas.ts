// Import Node.js Dependencies
import { mock } from "node:test";

// Import Internal Dependencies
import { EventTargetAdapter } from "./eventTarget.ts";

export type TouchEventType =
  | "touchstart"
  | "touchend"
  | "touchmove"
  | "touchcancel";

export class CanvasAdapter extends EventTargetAdapter {
  clientWidth = 800;
  clientHeight = 600;
  rect = { left: 0, top: 0 };
  style = { cursor: "auto" };

  requestFullscreen = mock.fn(() => Promise.resolve());
  requestPointerLock = mock.fn(() => Promise.resolve());
  focus = mock.fn();
  getBoundingClientRect = mock.fn(() => this.rect);

  dispatchTouchEvent(
    type: TouchEventType,
    touches: Touch[]
  ) {
    const event = {
      type,
      changedTouches: touches,
      preventDefault: mock.fn()
    };
    this.dispatch(type, event);

    return event;
  }
}
