// Import Node.js Dependencies
import {
  before,
  afterEach
} from "node:test";

// Import Third-party Dependencies
import { Window } from "happy-dom";

// Import Internal Dependencies
import type {
  CornerResizeHandle,
  ResizeHandle
} from "../src/index.ts";

// CONSTANTS
const kWindow = new Window();

before(() => {
  const { document, HTMLDivElement, KeyboardEvent, MouseEvent, PointerEvent } = kWindow;

  Object.assign(globalThis, { document, HTMLDivElement, KeyboardEvent, MouseEvent, PointerEvent });
});

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.className = "";
});

export function makeTarget(): HTMLElement {
  const container = document.createElement("div");
  const target = document.createElement("div");
  container.append(target);
  document.body.append(container);
  mockSize(target, 200, 150);

  return target;
}

export function mockSize(
  element: Element,
  width: number,
  height: number
): void {
  element.getBoundingClientRect = () => {
    const rect = { width, height };

    return rect as DOMRect;
  };
}

export function track(
  handle: ResizeHandle | CornerResizeHandle
): { events: string[]; captured: Set<number>; } {
  const events: string[] = [];
  for (const name of ["dragStart", "drag", "dragEnd"]) {
    handle.addEventListener(name, () => events.push(name));
  }

  const captured = new Set<number>();
  handle.handleElt.setPointerCapture = (id) => {
    captured.add(id);
  };
  handle.handleElt.releasePointerCapture = (id) => {
    captured.delete(id);
  };

  return { events, captured };
}

export function firePointer(
  handle: ResizeHandle | CornerResizeHandle,
  type: string,
  init?: PointerEventInit
): PointerEvent {
  const event = new PointerEvent(type, {
    cancelable: true,
    pointerId: 7,
    ...init
  });
  handle.handleElt.dispatchEvent(event);

  return event;
}
