// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kEmulatedBrowserWindow = new Window();
const kDomGlobals = new Set([
  "CSSStyleSheet",
  "Document",
  "DocumentFragment",
  "MutationObserver",
  "Node",
  "ShadowRoot",
  "Text"
]);

function createImageData(
  width: number,
  height: number
) {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4)
  };
}

const kCanvas2DStub = new Proxy<Record<string, unknown>>({
  createImageData,
  measureText: ({ length }: string) => {
    return { width: length };
  },
  getImageData: (
    _x: number,
    _y: number,
    width: number,
    height: number
  ) => createImageData(width, height)
}, {
  get(target: Record<string, unknown>, property: string) {
    if (!(property in target)) {
      target[property] = () => void 0;
    }

    return target[property];
  },
  set(
    target: Record<string, unknown>,
    property: string,
    value: unknown
  ) {
    target[property] = value;

    return true;
  }
});

const kElementConstructors = Object.fromEntries(
  Object.keys(kEmulatedBrowserWindow)
    .filter((key) => kDomGlobals.has(key) || (key.startsWith("HTML") && key.endsWith("Element")))
    .map((key) => [
      key,
      kEmulatedBrowserWindow[key as keyof Window]
    ])
);

Object.assign(globalThis, {
  ...kElementConstructors,
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document,
  customElements: kEmulatedBrowserWindow.customElements,
  CustomEvent: kEmulatedBrowserWindow.CustomEvent,
  localStorage: kEmulatedBrowserWindow.localStorage,
  PointerEvent: kEmulatedBrowserWindow.PointerEvent,
  MouseEvent: kEmulatedBrowserWindow.MouseEvent,
  KeyboardEvent: kEmulatedBrowserWindow.KeyboardEvent
});

Object.assign(kEmulatedBrowserWindow.HTMLCanvasElement.prototype, {
  getContext: (contextId: string) => (contextId === "2d" ? kCanvas2DStub : null)
});
