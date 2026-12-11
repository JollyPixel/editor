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

const kElementConstructors = Object.fromEntries(
  Object.keys(kEmulatedBrowserWindow)
    .filter((key) => kDomGlobals.has(key) || (key.startsWith("HTML") && key.endsWith("Element")))
    .map((key): [string, unknown] => [
      key,
      Reflect.get(kEmulatedBrowserWindow, key)
    ])
);

Object.assign(globalThis, {
  ...kElementConstructors,
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document,
  customElements: kEmulatedBrowserWindow.customElements,
  Element: kEmulatedBrowserWindow.Element,
  Event: kEmulatedBrowserWindow.Event,
  CustomEvent: kEmulatedBrowserWindow.CustomEvent,
  EventTarget: kEmulatedBrowserWindow.EventTarget,
  MouseEvent: kEmulatedBrowserWindow.MouseEvent,
  KeyboardEvent: kEmulatedBrowserWindow.KeyboardEvent,
  getComputedStyle: kEmulatedBrowserWindow.getComputedStyle.bind(kEmulatedBrowserWindow)
});

const kFrameTimers = new Map<number, ReturnType<typeof setTimeout>>();
let lastFrameHandle = 0;

Object.assign(globalThis, {
  requestAnimationFrame(
    callback: FrameRequestCallback
  ): number {
    const handle = ++lastFrameHandle;
    kFrameTimers.set(handle, setTimeout(() => {
      kFrameTimers.delete(handle);
      callback(performance.now());
    }, 16));

    return handle;
  },
  cancelAnimationFrame(
    handle: number
  ): void {
    clearTimeout(kFrameTimers.get(handle));
    kFrameTimers.delete(handle);
  }
});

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

const kStub2dContext = {
  beginPath: () => undefined,
  arc: () => undefined,
  fill: () => undefined,
  fillStyle: "",
  imageSmoothingEnabled: false,
  createImageData,
  putImageData: () => undefined,
  getImageData: (
    _x: number,
    _y: number,
    width: number,
    height: number
  ) => createImageData(width, height)
};

function stubGetContext(
  contextId: string
): typeof kStub2dContext | null {
  return contextId === "2d" ? kStub2dContext : null;
}

Object.assign(kEmulatedBrowserWindow.HTMLCanvasElement.prototype, {
  getContext: stubGetContext
});
