// Import Internal Dependencies
import { EDITOR_WINDOW_NAME_PREFIX } from "./windowName.ts";

export interface ShellWindow {
  port: Window;
  framed: boolean;
}

export function shellWindow(): ShellWindow | null {
  const opener: Window | null = window.opener ?? null;
  if (opener !== null && window.name.startsWith(EDITOR_WINDOW_NAME_PREFIX)) {
    return {
      port: opener,
      framed: false
    };
  }

  return window.parent === window ?
    null :
    {
      port: window.parent,
      framed: true
    };
}
