// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kEmulatedBrowserWindow = new Window({
  url: "http://localhost/"
});
const kDomGlobals = [
  "CSSStyleSheet",
  "CustomEvent",
  "Document",
  "DocumentFragment",
  "DOMParser",
  "Element",
  "Event",
  "EventTarget",
  "InputEvent",
  "KeyboardEvent",
  "MouseEvent",
  "MutationObserver",
  "Node",
  "NodeFilter",
  "PointerEvent",
  "ResizeObserver",
  "ShadowRoot",
  "Text",
  "TreeWalker",
  "customElements",
  "document",
  ...Object.keys(kEmulatedBrowserWindow).filter((key) => /^HTML\w*Element$/.test(key))
];
const kDomFunctions = ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"] as const;

Object.assign(globalThis, {
  window: kEmulatedBrowserWindow,
  ...Object.fromEntries(kDomGlobals.map((key) => [key, Reflect.get(kEmulatedBrowserWindow, key)])),
  ...Object.fromEntries(kDomFunctions.map((key) => [
    key,
    kEmulatedBrowserWindow[key].bind(kEmulatedBrowserWindow)
  ]))
});
