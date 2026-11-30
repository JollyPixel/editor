// Import Third-party Dependencies
import {
  BrowserWindow,
  dialog,
  screen,
  shell,
  type MessageBoxSyncOptions
} from "electron";

// Import Internal Dependencies
import type { StudioDesktop } from "./StudioWindow.ts";
import { paintTitleBar } from "./titleBar.ts";

// CONSTANTS
const kLeaveChoice = 0;
const kLeaveQuestion: MessageBoxSyncOptions = {
  type: "question",
  title: "Unsaved changes",
  message: "Leave this page?",
  detail: "Changes that have not reached the server will be lost.",
  buttons: ["Leave", "Stay"],
  defaultId: 1,
  cancelId: 1
};

export function electronStudioDesktop(): StudioDesktop<BrowserWindow> {
  return {
    create: (options) => new BrowserWindow(options),
    openExternal(url) {
      void shell.openExternal(url);
    },
    workAreas: () => screen.getAllDisplays().map((display) => display.workArea),
    confirmLeave: (window) => (
      dialog.showMessageBoxSync(window, kLeaveQuestion) === kLeaveChoice
    ),
    paintTitleBar
  };
}
