// Import Internal Dependencies
import { STATE_DIRECTORY } from "../../constants.ts";

export const DEFAULT_IGNORED_PATHS: readonly string[] = [
  `${STATE_DIRECTORY}/**`,
  ".git/**",
  "node_modules/**",
  "dist/**"
];
