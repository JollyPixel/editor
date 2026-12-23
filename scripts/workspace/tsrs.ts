// Import Node.js Dependencies
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TSRS_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.resolve("tsrs/package.json"))),
  "bin",
  "tsrs"
);
