// Import Third-party Dependencies
import type { Logger } from "@jolly-pixel/network";
import {
  BlankTransport,
  LogLayer
} from "loglayer";

export interface RecordedLog {
  level: string;
  message: string;
  fields: Record<string, unknown>;
}

export interface RecordingLogger {
  logger: Logger;
  logs: RecordedLog[];
  errors(): string[];
}

export function recordingLogger(): RecordingLogger {
  const logs: RecordedLog[] = [];

  return {
    logger: new LogLayer({
      transport: new BlankTransport({
        shipToLogger: ({ logLevel, messages, data }) => {
          logs.push({
            level: logLevel,
            message: messages.join(" "),
            fields: data ?? {}
          });

          return [];
        }
      })
    }),
    logs,
    errors: () => logs
      .filter(({ level }) => level === "error")
      .map(({ message }) => message)
  };
}
