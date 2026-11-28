// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import { utilityProcess } from "electron";

// Import Internal Dependencies
import type { LogStream } from "../preload/api.ts";
import type { ServerOptions } from "../server/protocol.ts";
import type { ServerProcess } from "./LocalServer.ts";

export type OutputSink = (stream: LogStream, chunk: string) => void;

export function forkServer(
  entry: string,
  options: ServerOptions,
  output: OutputSink
): ServerProcess {
  const child = utilityProcess.fork(entry, [JSON.stringify(options)], {
    serviceName: "JollyPixel server",
    stdio: "pipe"
  });
  child.stdout?.pipe(process.stdout);
  child.stderr?.pipe(process.stderr);
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => output("stdout", chunk));
  child.stderr?.on("data", (chunk: string) => output("stderr", chunk));

  return {
    post(command) {
      child.postMessage(command);
    },
    onReport(listener) {
      child.on("message", listener);
    },
    onExit(listener) {
      child.on("exit", listener);
    },
    kill() {
      child.kill();
    }
  };
}
