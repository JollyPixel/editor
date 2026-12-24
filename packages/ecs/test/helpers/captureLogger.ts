// Import Internal Dependencies
import { Logger } from "../../src/systems/Logger.ts";

export function createCaptureLogger() {
  const logs: unknown[][] = [];
  const warnings: unknown[][] = [];
  const errors: unknown[][] = [];
  const logger = new Logger({
    level: "trace",
    namespaces: ["*"],
    adapter: {
      log: (...args) => logs.push(args),
      warn: (...args) => warnings.push(args),
      error: (...args) => errors.push(args)
    }
  });

  return { logger, logs, warnings, errors };
}
