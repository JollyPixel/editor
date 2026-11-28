// Import Third-party Dependencies
import { contextBridge } from "electron";
import {
  PREFERENCES_MIRROR_KEY,
  type PreferencesMirror
} from "@jolly-pixel/studio/src/preferences/PreferencesMirror.ts";

// Import Internal Dependencies
import type {
  MainInvoker,
  StudioInvokes
} from "./api.ts";
import { invokeMain } from "./invokeMain.ts";

const call: MainInvoker<StudioInvokes> = invokeMain;
const mirror: PreferencesMirror = {
  read: () => call("preferences:read"),
  write: (scope, overrides) => call("preferences:write", scope, overrides)
};

contextBridge.exposeInMainWorld(PREFERENCES_MIRROR_KEY, mirror);
