// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";
import { errorMessage } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { PlayLogLevel } from "../window/protocol.ts";
import type { PlayReport } from "./report/PlayReporter.ts";
import { errorTrace } from "./report/PlayTrace.ts";

// CONSTANTS
const kDebugParam = "debug";
const kAllNamespaces = "*";
const kPlayLevels: Record<Exclude<Systems.Logger["level"], "void">, PlayLogLevel> = {
  trace: "debug",
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
  fatal: "error"
};

export interface PlayLoggerOptions {
  search: string;
  /**
   * @default console
   */
  adapter?: Systems.LoggerOptions["adapter"];
  logged: (report: PlayReport, cause: unknown) => void;
}

export function playLogger(
  options: PlayLoggerOptions
): Systems.Logger {
  const { search, adapter, logged } = options;
  const patterns = new URLSearchParams(search).get(kDebugParam);

  return new Systems.Logger({
    level: patterns === null ? "warn" : "trace",
    namespaces: patterns === null ? [] : debugPatterns(patterns),
    adapter,
    listener: ({ level, namespace, message, meta }) => {
      const cause = meta?.error;
      logged(
        {
          level: kPlayLevels[level],
          source: "logger",
          namespace,
          message: reportLine(message, meta),
          trace: errorTrace(cause)
        },
        cause
      );
    }
  });
}

function debugPatterns(
  value: string
): string[] {
  const patterns = value
    .split(",")
    .map((pattern) => pattern.trim())
    .filter((pattern) => pattern !== "");

  return patterns.length === 0 ? [kAllNamespaces] : patterns;
}

function reportLine(
  message: string,
  meta: Record<string, unknown> | undefined
): string {
  if (meta === undefined) {
    return message;
  }

  const details = Object.entries(meta).map(
    ([key, value]) => `${key}: ${errorMessage(value)}`
  );

  return `${message} (${details.join(", ")})`;
}
