// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kEmulatedBrowserWindow = new Window({
  url: "http://localhost/"
});
const kReplacedGlobals = new Set([
  "Event",
  "CustomEvent",
  "EventTarget",
  "MessageEvent"
]);

for (const key of Object.keys(kEmulatedBrowserWindow)) {
  if (kReplacedGlobals.has(key) || !(key in globalThis)) {
    Reflect.set(globalThis, key, Reflect.get(kEmulatedBrowserWindow, key));
  }
}
Object.assign(globalThis, {
  window: kEmulatedBrowserWindow,
  document: kEmulatedBrowserWindow.document
});
