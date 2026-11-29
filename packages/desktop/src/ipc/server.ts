export interface ServerOptions {
  state: string;
  folder: string;
  portFile: string;
}

export interface ListedProject {
  slug: string;
  root: string;
  unavailable: string | null;
}

export type ServerCall =
  | { name: "list"; }
  | { name: "add"; root: string; }
  | { name: "create"; root: string; }
  | { name: "forget"; slug: string; }
  | { name: "create-owner"; username: string; password: string; };

export interface ServerCallResults {
  list: ListedProject[];
  add: void;
  create: string;
  forget: void;
  "create-owner": string;
}

export type ServerCallResult<TCall extends ServerCall> =
  ServerCallResults[TCall["name"]];

export interface StopCommand {
  type: "stop";
}

export interface CallCommand {
  type: "call";
  id: number;
  call: ServerCall;
}

export type ServerCommand = StopCommand | CallCommand;

export interface ServerReady {
  type: "ready";
  url: string;
  sessionCookie: string | null;
}

export interface ServerFailed {
  type: "failed";
  message: string;
}

export type StartReport = ServerReady | ServerFailed;

export type CallReply =
  | {
    type: "reply";
    id: number;
    ok: true;
    value: ServerCallResult<ServerCall>;
  }
  | { type: "reply"; id: number; ok: false; message: string; };

export interface ProjectsChanged {
  type: "projects-changed";
}

export type ServerReport = StartReport | CallReply | ProjectsChanged;
