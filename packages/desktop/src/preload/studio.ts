// Import Third-party Dependencies
import { contextBridge } from "electron";
import {
  INSTALLED_GOLEM_KEY,
  type InstalledGolem
} from "@jolly-pixel/studio/src/golem/InstalledGolem.ts";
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

const calls = pageCalls<StudioCalls>(STUDIO_CALLS);
const mirror: PreferencesMirror = calls.preferences;
const golem: InstalledGolem = calls.golem;

contextBridge.exposeInMainWorld(PREFERENCES_MIRROR_KEY, mirror);
contextBridge.exposeInMainWorld(INSTALLED_GOLEM_KEY, golem);
exposeFrame();
