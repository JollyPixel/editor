// Import Internal Dependencies
import type { LaunchMessage } from "#src/shell/protocol.ts";
import {
  ShellChannel,
  type ShellPort
} from "#src/shell/ShellChannel.ts";

// CONSTANTS
export const SHELL_ORIGIN = "http://studio.test";

export interface ShellChannelFixture extends Partial<
  Omit<LaunchMessage, "type">
> {
  port?: ShellPort;
  origin?: string;
  framed?: boolean;
}

export function shellChannel(
  fixture: ShellChannelFixture = {}
): ShellChannel {
  const {
    port = { postMessage: () => undefined },
    origin = SHELL_ORIGIN,
    framed = true,
    ...launch
  } = fixture;

  return new ShellChannel({
    port,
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
  });
}
