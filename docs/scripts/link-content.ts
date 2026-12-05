// Import Node.js Dependencies
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// CONSTANTS
const kContentDir = fileURLToPath(new URL("../content", import.meta.url));
const kPackagesDir = fileURLToPath(new URL("../../packages", import.meta.url));

if (!fs.existsSync(kContentDir)) {
  fs.symlinkSync(kPackagesDir, kContentDir, "junction");
}
