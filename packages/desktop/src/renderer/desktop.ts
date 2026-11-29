// Import Internal Dependencies
import type { DesktopApp } from "../ipc/pages.ts";

declare global {
  interface Window {
    jollyDesktop: DesktopApp;
  }
}

export const desktop = window.jollyDesktop;
