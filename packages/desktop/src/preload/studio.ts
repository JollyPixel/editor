// Import Third-party Dependencies
import { contextBridge } from "electron";
import {
  PREFERENCES_MIRROR_KEY,
  type PreferencesMirror
} from "@jolly-pixel/studio/src/preferences/PreferencesMirror.ts";

// Import Internal Dependencies
import {
  STUDIO_CALLS,
  type StudioCalls
} from "../ipc/pages.ts";
import {
  exposeFrame,
  pageCalls
} from "./bridge.ts";

const mirror: PreferencesMirror = pageCalls<StudioCalls>(STUDIO_CALLS).preferences;

contextBridge.exposeInMainWorld(PREFERENCES_MIRROR_KEY, mirror);
exposeFrame();
