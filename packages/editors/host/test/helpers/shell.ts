// Import Internal Dependencies
import type { LaunchMessage } from "#src/shell/protocol.ts";
import {
  ShellChannel,
  type ShellPort
} from "#src/shell/ShellChannel.ts";

// CONSTANTS
export const SHELL_ORIGIN = "http://studio.test";

export interface FakeParent {
  port: MessagePort & ShellPort;
  posted: unknown[];
  origins: string[];
  push(
    data: unknown,
    overrides?: MessageEventInit
  ): void;
}

export interface ShellFixture extends Partial<
  Omit<LaunchMessage, "type">
> {
  origin?: string;
  framed?: boolean;
}

export function fakeParent(): FakeParent {
  const posted: unknown[] = [];
  const origins: string[] = [];
  const port = Object.assign(new MessageChannel().port1, {
    postMessage(
      message: unknown,
      origin: string
    ): void {
      posted.push(message);
      origins.push(origin);
    }
  });

  return {
    port,
    posted,
    origins,
    push: (data, overrides) => {
      window.dispatchEvent(new MessageEvent("message", {
        source: port,
        origin: SHELL_ORIGIN,
        data,
        ...overrides
      }));
    }
  };
}

export function fakeShell(
  fixture: ShellFixture = {}
): FakeParent & { shell: ShellChannel; } {
  const {
    origin = SHELL_ORIGIN,
    framed = true,
    ...launch
  } = fixture;
  const parent = fakeParent();

  return {
    ...parent,
    shell: new ShellChannel({
      port: parent.port,
      origin,
      framed,
      launch: {
        type: "jolly-launch",
        target: "launch-target",
        identity: null,
        preferences: {},
        visible: true,
        ports: {},
        ...launch
      }
    })
  };
}
