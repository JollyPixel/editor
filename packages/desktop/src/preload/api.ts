// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";
import type {
  MirroredPreferences
} from "@jolly-pixel/studio/src/preferences/PreferencesMirror.ts";

// Import Internal Dependencies
import type { ListedProject } from "../server/protocol.ts";

export type { ListedProject };

export const LOG_LINES_KEPT = 5_000;

export type LocalServerStatus =
  | { state: "stopped"; }
  | { state: "starting"; }
  | { state: "running"; url: string; owner: boolean; }
  | { state: "stopping"; }
  | { state: "failed"; message: string; };

export type LogStream = "stdout" | "stderr" | "app";

export interface LogLine {
  stream: LogStream;
  text: string;
}

export interface RemoteServerDraft {
  label: string;
  url: string;
}

export interface RemoteServer extends RemoteServerDraft {
  id: string;
}

export interface AppInvokes {
  "local-server:start": () => void;
  "local-server:stop": () => void;
  "local-server:status": () => LocalServerStatus;
  "local-server:open": () => void;
  "local-server:open-window": () => void;
  "local-server:create-owner": (username: string, password: string) => void;
  "logs:read": () => LogLine[];
  "projects:list": () => ListedProject[];
  "projects:add": () => void;
  "projects:create": () => void;
  "projects:forget": (slug: string) => void;
  "projects:open": (slug: string) => void;
  "remotes:list": () => RemoteServer[];
  "remotes:add": (draft: RemoteServerDraft) => RemoteServer;
  "remotes:update": (id: string, draft: RemoteServerDraft) => RemoteServer;
  "remotes:remove": (id: string) => void;
  "remotes:open": (id: string) => void;
}

export interface StudioInvokes {
  "preferences:read": () => MirroredPreferences;
  "preferences:write": (scope: string, overrides: PreferenceOverrides) => void;
}

export type InvokeMap<TInvokes> = {
  [TChannel in keyof TInvokes]: (...args: never[]) => unknown;
};

export type MainInvoker<TInvokes extends InvokeMap<TInvokes>> = <
  TChannel extends keyof TInvokes & string
>(
  channel: TChannel,
  ...args: Parameters<TInvokes[TChannel]>
) => Promise<ReturnType<TInvokes[TChannel]>>;

export interface AppEvents {
  "local-server:status-changed": [LocalServerStatus];
  "logs:line": [LogLine];
  "projects:changed": [];
  "remotes:changed": [];
}

export type Unsubscribe = () => void;

export interface LocalServerApi {
  start(): Promise<void>;
  stop(): Promise<void>;
  status(): Promise<LocalServerStatus>;
  onStatus(listener: (status: LocalServerStatus) => void): Unsubscribe;
  open(): Promise<void>;
  openWindow(): Promise<void>;
  createOwner(username: string, password: string): Promise<void>;
}

export interface LogsApi {
  read(): Promise<LogLine[]>;
  onLine(listener: (line: LogLine) => void): Unsubscribe;
}

export interface ProjectsApi {
  list(): Promise<ListedProject[]>;
  add(): Promise<void>;
  create(): Promise<void>;
  forget(slug: string): Promise<void>;
  open(slug: string): Promise<void>;
  onChange(listener: () => void): Unsubscribe;
}

export interface RemotesApi {
  list(): Promise<RemoteServer[]>;
  add(draft: RemoteServerDraft): Promise<RemoteServer>;
  update(id: string, draft: RemoteServerDraft): Promise<RemoteServer>;
  remove(id: string): Promise<void>;
  open(id: string): Promise<void>;
  onChange(listener: () => void): Unsubscribe;
}

export interface DesktopApp {
  localServer: LocalServerApi;
  logs: LogsApi;
  projects: ProjectsApi;
  remotes: RemotesApi;
}
