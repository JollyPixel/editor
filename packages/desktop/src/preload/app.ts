// Import Third-party Dependencies
import { contextBridge } from "electron";

// Import Internal Dependencies
import {
  DESKTOP_CALLS,
  type AsyncCalls,
  type DesktopApp,
  type DesktopCalls,
  type DesktopEvents,
  type Subscriptions
} from "../ipc/pages.ts";
import {
  exposeFrame,
  pageCalls,
  subscriptions
} from "./bridge.ts";

const calls = pageCalls<DesktopCalls>(DESKTOP_CALLS);
const desktop: DesktopApp = {
  localServer: withEvents("localServer"),
  logs: withEvents("logs"),
  projects: withEvents("projects"),
  remotes: withEvents("remotes")
};

contextBridge.exposeInMainWorld("jollyDesktop", desktop);
exposeFrame();

function withEvents<TGroup extends keyof DesktopCalls & string>(
  group: TGroup
): AsyncCalls<DesktopCalls[TGroup]> & Subscriptions<DesktopEvents[TGroup]> {
  return {
    ...calls[group],
    ...subscriptions<DesktopEvents[TGroup]>(group)
  };
}
