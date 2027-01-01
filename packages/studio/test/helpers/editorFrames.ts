// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import { SHELL_PREFERENCES } from "../../shared/preferences.ts";
import { socketUrl } from "../../src/connection/socketUrl.ts";
import {
  EditorFrames,
  type EditorFramesOptions
} from "../../src/tabs/EditorFrames.ts";
import { sharedSections } from "./gameSettings.ts";
import { notificationQueue } from "./notifications.ts";

// CONSTANTS
export const FRAME_ORIGIN = "http://localhost";

let current: EditorFrames | undefined;

export function frameDefaults() {
  return {
    launchOrigin: FRAME_ORIGIN,
    socket: socketUrl(),
    share: {
      serve: (connector: MessagePort) => () => connector.close()
    },
    notifications: notificationQueue(),
    preferences: new Preferences(),
    sharedSections: sharedSections(),
    scopes: new PreferenceScopes(SHELL_PREFERENCES, [])
  };
}

export function editorFrames(
  options: Partial<EditorFramesOptions> = {}
): EditorFrames {
  const container = document.createElement("div");
  document.body.append(container);
  current = new EditorFrames({
    container,
    ...frameDefaults(),
    ...options
  });

  return current;
}

export function frame(): HTMLIFrameElement {
  const element = document.querySelector("iframe");
  assert.ok(element);

  return element;
}

export function recordPosts(
  target: Window | null = frame().contentWindow,
  ports: Transferable[] = []
): unknown[] {
  const posted: unknown[] = [];
  assert.ok(target);
  Object.assign(target, {
    postMessage: (message: unknown, origin: string, transfer: Transferable[] = []) => {
      posted.push(origin === FRAME_ORIGIN ? message : { misdirected: origin });
      ports.push(...transfer);
    }
  });

  return posted;
}

export function postFrom(
  source: MessageEventSource | null,
  data: unknown
): void {
  window.dispatchEvent(new MessageEvent("message", {
    source,
    origin: FRAME_ORIGIN,
    data
  }));
}

export function postFromFrame(
  data: unknown
): void {
  postFrom(frame().contentWindow, data);
}

export function launchFrame(): void {
  postFromFrame({ type: "jolly-ready" });
}

export function disposeFrames(): void {
  current?.dispose();
  current = undefined;
  document.body.replaceChildren();
}
