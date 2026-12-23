// Import Third-party Dependencies
import { Window } from "happy-dom";

// Import Internal Dependencies
import { isApplePlatform } from "../../src/index.ts";

// CONSTANTS
const kWindow = new Window();
export const MOD: KeyEventData = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };

export interface KeyEventData extends Omit<KeyboardEventInit, "view"> {
  target?: unknown;
}

export function createKeyEvent(
  type: "keydown" | "keypress" | "keyup",
  eventData: KeyEventData
): KeyboardEvent {
  const { target, ...init } = eventData;
  const event = new kWindow.KeyboardEvent(type, { cancelable: true, ...init });
  if (target !== undefined) {
    Object.defineProperty(event, "composedPath", { value: () => [target] });
  }

  return event as unknown as KeyboardEvent;
}

export function createElement(
  tagName: string,
  type = ""
) {
  const element = kWindow.document.createElement(tagName);
  element.setAttribute("type", type);

  return element;
}
