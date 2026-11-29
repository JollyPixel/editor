// Import Internal Dependencies
import {
  LocalServer,
  type ServerProcess
} from "../../src/main/LocalServer.ts";
import type { LocalServerStatus } from "../../src/preload/api.ts";
import type {
  ServerCommand,
  ServerReport
} from "../../src/server/protocol.ts";

export type SignIn = (url: URL, sessionCookie: string) => Promise<void>;

export interface LocalServerFixture {
  server: LocalServer;
  processes: FakeProcess[];
  statuses: LocalServerStatus[];
}

export class FakeProcess implements ServerProcess {
  commands: ServerCommand[] = [];
  killed = false;
  #reportListeners: ((report: ServerReport) => void)[] = [];
  #exitListeners: ((code: number) => void)[] = [];

  post(
    command: ServerCommand
  ): void {
    this.commands.push(command);
  }

  onReport(
    listener: (report: ServerReport) => void
  ): void {
    this.#reportListeners.push(listener);
  }

  onExit(
    listener: (code: number) => void
  ): void {
    this.#exitListeners.push(listener);
  }

  kill(): void {
    this.killed = true;
    this.exit(1);
  }

  report(
    report: ServerReport
  ): void {
    for (const listener of this.#reportListeners) {
      listener(report);
    }
  }

  exit(
    code: number
  ): void {
    for (const listener of this.#exitListeners) {
      listener(code);
    }
  }
}

export function createServer(
  signIn: SignIn = () => Promise.resolve()
): LocalServerFixture {
  const processes: FakeProcess[] = [];
  const statuses: LocalServerStatus[] = [];
  const server = new LocalServer({
    spawn() {
      const child = new FakeProcess();
      processes.push(child);

      return child;
    },
    signIn
  });
  server.on("status", (status) => statuses.push(status));

  return {
    server,
    processes,
    statuses
  };
}

export function runningServer(): LocalServerFixture {
  const fixture = createServer();
  fixture.server.start();
  fixture.processes[0].report({
    type: "ready",
    url: "http://127.0.0.1:4100/",
    sessionCookie: null
  });

  return fixture;
}
