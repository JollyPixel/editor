// Import Third-party Dependencies
import {
  contextBridge,
  ipcRenderer,
  type IpcRendererEvent
} from "electron";
import {
  DESKTOP_FRAME_KEY,
  type DesktopFrame
} from "@jolly-pixel/editor.host/desktop-frame";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import icon from "../../assets/icon-small.svg?inline";
import {
  ANY_PAGE_CALLS,
  pageChannel,
  type AnyPageCalls,
  type AsyncCalls,
  type CallTable,
  type Subscriptions
} from "../ipc/pages.ts";

// CONSTANTS
const kRemotePrefix = /^Error invoking remote method '[^']+': (?:\w*Error: )?/;

export type PageCalls<TCalls> = {
  [TGroup in keyof TCalls]: AsyncCalls<TCalls[TGroup]>;
};

type Forwarded = (...payload: unknown[]) => void;

export function pageCalls<TCalls>(
  table: CallTable<TCalls>
): PageCalls<TCalls> {
  const tables: Readonly<Record<string, object>> = table;
  const groups = Object.entries(tables).map(([group, calls]) => [
    group,
    Object.fromEntries(Object.keys(calls).map((name) => [
      name,
      (...args: unknown[]) => invokeMain(pageChannel(group, name), args)
    ]))
  ]);

  return Object.fromEntries(groups) as PageCalls<TCalls>;
}

export function exposeFrame(): void {
  const frame: DesktopFrame = {
    ...pageCalls<AnyPageCalls>(ANY_PAGE_CALLS).frame,
    icon
  };
  contextBridge.exposeInMainWorld(DESKTOP_FRAME_KEY, frame);
}

export function subscriptions<TEvents>(
  group: string
): Subscriptions<TEvents> {
  return {
    on(event, listener) {
      const channel = pageChannel(group, event);
      const forwarded = listener as Forwarded;
      function forward(
        _event: IpcRendererEvent,
        ...payload: unknown[]
      ): void {
        forwarded(...payload);
      }
      ipcRenderer.on(channel, forward);

      return () => ipcRenderer.off(channel, forward);
    }
  };
}

async function invokeMain(
  channel: string,
  args: unknown[]
): Promise<unknown> {
  try {
    return await ipcRenderer.invoke(channel, ...args);
  }
  catch (error) {
    throw new Error(
      errorMessage(error).replace(kRemotePrefix, ""),
      { cause: error }
    );
  }
}
