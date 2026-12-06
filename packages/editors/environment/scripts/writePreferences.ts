// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import { writeEditorPreferences } from "@jolly-pixel/asset-server/node";

await writeEditorPreferences(process.cwd());
