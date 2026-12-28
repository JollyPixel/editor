// Import Third-party Dependencies
import { Window } from "happy-dom";

// CONSTANTS
const kWindow = new Window({
  url: "http://localhost/"
});

Object.assign(globalThis, {
  window: kWindow,
  document: kWindow.document,
  location: kWindow.location,
  MessageEvent: kWindow.MessageEvent
});
