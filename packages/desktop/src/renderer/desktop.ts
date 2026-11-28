// Import Internal Dependencies
import type { DesktopApp } from "../preload/api.ts";

declare global {
  interface Window {
    jollyDesktop: DesktopApp;
  }
}

export const desktop = window.jollyDesktop;
