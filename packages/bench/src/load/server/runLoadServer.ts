// Import Node.js Dependencies
import type { Server } from "node:http";

// Import Internal Dependencies
import { ServerProbe } from "./ServerProbe.ts";
import type {
  ServerCommand,
  ServerEvent
} from "../protocol.ts";

export function loadServerConfig<TServerConfig>(): TServerConfig {
  return JSON.parse(process.argv[2]);
}

export function runLoadServer(
  httpServer: Server,
  close: () => void | Promise<void>
): void {
  const probe = new ServerProbe(httpServer);

  process.on("message", (command: ServerCommand) => {
    if (command.type === "mark") {
      probe.mark();
    }
    else {
      process.send?.({
        type: "sample",
        sample: probe.sample()
      } satisfies ServerEvent);
    }
  });
  process.on("disconnect", () => void close());

  httpServer.listen(0, "127.0.0.1", () => {
    const address = httpServer.address();
    if (address !== null && typeof address === "object") {
      process.send?.({
        type: "listening",
        port: address.port
      } satisfies ServerEvent);
    }
  });
}
