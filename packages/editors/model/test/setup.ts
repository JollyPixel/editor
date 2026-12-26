// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kEmulatedBrowserWindow = new Window({
  url: "http://localhost/"
});
const kEvents = /^(Custom|Keyboard|Mouse|Pointer|Progress)?Event(Target)?$/;
const kNodes = /^(HTML\w*Element|Element|Node|NodeFilter|Text|Comment|Document|DocumentFragment|ShadowRoot)$/;
const kServices = /^(CSSStyleSheet|MutationObserver|ResizeObserver|TreeWalker)$/;

Object.assign(globalThis, {
  ...Object.fromEntries(
    Object.getOwnPropertyNames(kEmulatedBrowserWindow)
      .filter((key) => [kEvents, kNodes, kServices].some((names) => names.test(key)))
      .map((key) => [key, Reflect.get(kEmulatedBrowserWindow, key)])
  ),
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document,
  customElements: kEmulatedBrowserWindow.customElements,
  localStorage: kEmulatedBrowserWindow.localStorage,
  getComputedStyle: kEmulatedBrowserWindow.getComputedStyle.bind(kEmulatedBrowserWindow),
  requestAnimationFrame: kEmulatedBrowserWindow.requestAnimationFrame.bind(kEmulatedBrowserWindow),
  cancelAnimationFrame: kEmulatedBrowserWindow.cancelAnimationFrame.bind(kEmulatedBrowserWindow)
});
