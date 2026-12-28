// Import Internal Dependencies
import {
  PLAY_LOG_LEVELS,
  type PlayLogLevel
} from "../../window/protocol.ts";
import { formatValues } from "./formatValues.ts";
import type { PlayReport } from "./PlayReporter.ts";
import {
  callTrace,
  errorTrace
} from "./PlayTrace.ts";

export type CapturedConsole = Pick<Console, PlayLogLevel>;

export type ConsoleCall = Pick<PlayReport, "level" | "message" | "trace">;

export interface ConsoleCapture {
  /**
   * The console methods saved before the capture: what they write is not
   * reported.
   */
  readonly original: CapturedConsole;
  release(): void;
}

export function captureConsole(
  target: CapturedConsole,
  called: (call: ConsoleCall) => void
): ConsoleCapture {
  const originals = PLAY_LOG_LEVELS.map((level) => [level, target[level]] as const);
  const original: CapturedConsole = {
    debug: target.debug.bind(target),
    log: target.log.bind(target),
    info: target.info.bind(target),
    warn: target.warn.bind(target),
    error: target.error.bind(target)
  };
  let reporting = false;

  for (const [level, method] of originals) {
    target[level] = (...values: unknown[]) => {
      method.apply(target, values);
      if (reporting) {
        return;
      }

      reporting = true;
      try {
        const error = values.find((value) => value instanceof Error);
        called({
          level,
          message: formatValues(values),
          trace: error === undefined ? callTrace() : errorTrace(error)
        });
      }
      finally {
        reporting = false;
      }
    };
  }

  return {
    original,
    release: () => {
      for (const [level, method] of originals) {
        target[level] = method;
      }
    }
  };
}
