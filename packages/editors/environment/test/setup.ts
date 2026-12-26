// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kWindow = new Window({
  url: "http://localhost/"
});
const kNodes = /^(HTML\w*Element|Element|Node|NodeFilter|Text|Document|DocumentFragment|ShadowRoot)$/;
const kServices = /^(\w*Event|EventTarget|CSSStyleSheet|MutationObserver|ResizeObserver|TreeWalker)$/;

Object.assign(globalThis, {
  ...Object.fromEntries(
    Object.getOwnPropertyNames(kWindow)
      .filter((key) => kNodes.test(key) || kServices.test(key))
      .map((key) => [key, Reflect.get(kWindow, key)])
  ),
  window: kWindow,
  document: kWindow.document,
  customElements: kWindow.customElements,
  getComputedStyle: kWindow.getComputedStyle.bind(kWindow),
  requestAnimationFrame: kWindow.requestAnimationFrame.bind(kWindow),
  cancelAnimationFrame: kWindow.cancelAnimationFrame.bind(kWindow)
});
