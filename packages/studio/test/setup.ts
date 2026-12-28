// Import Third-party Dependencies
import { setPasswordHashing } from "@jolly-pixel/accounts/node";
import { Window } from "happy-dom";

// Import Internal Dependencies
import "./decorators.ts";

// CONSTANTS
const kEmulatedBrowserWindow = new Window({
  url: "http://localhost/",
  settings: {
    enableIframePageLoading: true,
    navigation: {
      disableChildFrameNavigation: true
    }
  }
});
const kDomGlobals = new Set([
  "Comment",
  "CSSStyleSheet",
  "Document",
  "DocumentFragment",
  "DOMParser",
  "Element",
  "IntersectionObserver",
  "MutationObserver",
  "Node",
  "NodeFilter",
  "ResizeObserver",
  "ShadowRoot",
  "Text",
  "TreeWalker"
]);
const kDomConstructors = Object.fromEntries(
  Object.keys(kEmulatedBrowserWindow)
    .filter((key) => kDomGlobals.has(key) || /^HTML\w*Element$/.test(key))
    .map((key) => [
      key,
      Reflect.get(kEmulatedBrowserWindow, key)
    ])
);

setPasswordHashing("weak");
Object.assign(globalThis, {
  ...kDomConstructors,
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document,
  customElements: kEmulatedBrowserWindow.customElements,
  location: kEmulatedBrowserWindow.location,
  sessionStorage: kEmulatedBrowserWindow.sessionStorage,
  Event: kEmulatedBrowserWindow.Event,
  CustomEvent: kEmulatedBrowserWindow.CustomEvent,
  KeyboardEvent: kEmulatedBrowserWindow.KeyboardEvent,
  MessageEvent: kEmulatedBrowserWindow.MessageEvent,
  EventTarget: kEmulatedBrowserWindow.EventTarget,
  getComputedStyle: kEmulatedBrowserWindow.getComputedStyle.bind(
    kEmulatedBrowserWindow
  )
});
Object.assign(kEmulatedBrowserWindow.HTMLElement.prototype, {
  showPopover: () => undefined,
  hidePopover: () => undefined
});
Object.assign(kEmulatedBrowserWindow.HTMLAnchorElement.prototype, {
  click(
    this: HTMLAnchorElement
  ): void {
    if (!this.hasAttribute("download")) {
      HTMLElement.prototype.click.call(this);
    }
  }
});
