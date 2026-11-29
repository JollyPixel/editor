// Import Third-party Dependencies
import {
  contextBridge,
  ipcRenderer,
  type IpcRendererEvent
} from "electron";

// Import Internal Dependencies
import type {
  AppEvents,
  AppInvokes,
  DesktopApp,
  MainInvoker,
  Unsubscribe
} from "./api.ts";
import { invokeMain } from "./invokeMain.ts";

const call: MainInvoker<AppInvokes> = invokeMain;
const desktop: DesktopApp = {
  localServer: {
    start: () => call("local-server:start"),
    stop: () => call("local-server:stop"),
    status: () => call("local-server:status"),
    open: () => call("local-server:open"),
    openWindow: () => call("local-server:open-window"),
    createOwner: (username, password) => call(
      "local-server:create-owner",
      username,
      password
    ),
    onStatus: (listener) => subscribe("local-server:status-changed", listener)
  },
  logs: {
    read: () => call("logs:read"),
    onLine: (listener) => subscribe("logs:line", listener)
  },
  projects: {
    list: () => call("projects:list"),
    add: () => call("projects:add"),
    create: () => call("projects:create"),
    forget: (slug) => call("projects:forget", slug),
    open: (slug) => call("projects:open", slug),
    onChange: (listener) => subscribe("projects:changed", listener)
  },
  remotes: {
    list: () => call("remotes:list"),
    add: (draft) => call("remotes:add", draft),
    update: (id, draft) => call("remotes:update", id, draft),
    remove: (id) => call("remotes:remove", id),
    open: (id) => call("remotes:open", id),
    onChange: (listener) => subscribe("remotes:changed", listener)
  }
};

contextBridge.exposeInMainWorld("jollyDesktop", desktop);

function subscribe<TChannel extends keyof AppEvents>(
  channel: TChannel,
  listener: (...payload: AppEvents[TChannel]) => void
): Unsubscribe {
  function forward(
    _event: IpcRendererEvent,
    ...payload: AppEvents[TChannel]
  ): void {
    listener(...payload);
  }
  ipcRenderer.on(channel, forward);

  return () => ipcRenderer.off(channel, forward);
}
