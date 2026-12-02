// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";
import type {
  MirroredPreferences
} from "@jolly-pixel/studio/src/preferences/PreferencesMirror.ts";
import type {
  DesktopFrameEntry
} from "@jolly-pixel/editor.host/desktop-frame";

// Import Internal Dependencies
import type { ListedProject } from "./server.ts";

export type { ListedProject };

// CONSTANTS
export const LOG_LINES_KEPT = 5_000;
export const DESKTOP_CALLS = {
  localServer: {
    start: [],
    stop: [],
    status: [],
    open: [],
    openWindow: [],
    createOwner: ["text", "text"]
  },
  logs: {
    read: []
  },
  projects: {
    list: [],
    add: [],
    create: [],
    forget: ["id"],
    open: ["id"]
  },
  remotes: {
    list: [],
    add: ["draft"],
    update: ["id", "draft"],
    remove: ["id"],
    open: ["id"]
  }
} as const satisfies CallTable<DesktopCalls>;
export const STUDIO_CALLS = {
  preferences: {
    read: [],
    write: ["id", "overrides"]
  },
  golem: {
    commandLine: []
  }
} as const satisfies CallTable<StudioCalls>;
export const ANY_PAGE_CALLS = {
  frame: {
    menu: [],
    run: ["id"]
  }
} as const satisfies CallTable<AnyPageCalls>;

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

export interface DesktopCalls {
  localServer: {
    start(): void;
    stop(): void;
    status(): LocalServerStatus;
    open(): void;
    openWindow(): void;
    createOwner(username: string, password: string): void;
  };
  logs: {
    read(): LogLine[];
  };
  projects: {
    list(): ListedProject[];
    add(): void;
    create(): void;
    forget(slug: string): void;
    open(slug: string): void;
  };
  remotes: {
    list(): RemoteServer[];
    add(draft: RemoteServerDraft): RemoteServer;
    update(id: string, draft: RemoteServerDraft): RemoteServer;
    remove(id: string): void;
    open(id: string): void;
  };
}

export interface DesktopEvents {
  localServer: {
    status: [LocalServerStatus];
  };
  logs: {
    line: [LogLine];
  };
  projects: {
    changed: [];
  };
  remotes: {
    changed: [];
  };
}

export interface StudioCalls {
  preferences: {
    read(): MirroredPreferences;
    write(scope: string, overrides: PreferenceOverrides): void;
  };
  golem: {
    commandLine(): string;
  };
}

export interface AnyPageCalls {
  frame: {
    menu(): DesktopFrameEntry[];
    run(id: string): void;
  };
}

export interface ArgumentTypes {
  id: string;
  text: string;
  draft: RemoteServerDraft;
  overrides: PreferenceOverrides;
}

export type ArgumentKind = keyof ArgumentTypes;

type KindOf<TValue> = {
  [TKind in ArgumentKind]: [TValue] extends [ArgumentTypes[TKind]] ?
    [ArgumentTypes[TKind]] extends [TValue] ? TKind : never :
    never;
}[ArgumentKind];

type ArgumentKinds<TCall> = TCall extends (...args: infer TArgs) => unknown ?
  { readonly [TIndex in keyof TArgs]: KindOf<TArgs[TIndex]>; } :
  never;

export type CallTable<TCalls> = {
  readonly [TGroup in keyof TCalls]: {
    readonly [TName in keyof TCalls[TGroup]]:
    ArgumentKinds<TCalls[TGroup][TName]>;
  };
};

export type Unsubscribe = () => void;

export type AsyncCalls<TGroup> = {
  [TName in keyof TGroup]: TGroup[TName] extends (
    ...args: infer TArgs
  ) => infer TResult ?
    (...args: TArgs) => Promise<TResult> :
    never;
};

export interface Subscriptions<TEvents> {
  on<TEvent extends keyof TEvents & string>(
    event: TEvent,
    listener: (...payload: Extract<TEvents[TEvent], unknown[]>) => void
  ): Unsubscribe;
}

export type DesktopApp = {
  [TGroup in keyof DesktopCalls]: AsyncCalls<DesktopCalls[TGroup]> &
    Subscriptions<DesktopEvents[TGroup]>;
};

export function pageChannel(
  group: string,
  name: string
): string {
  return `${group}:${name}`;
}
