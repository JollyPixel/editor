// Import Third-party Dependencies
import squirrelStarted from "electron-squirrel-startup";

if (!squirrelStarted) {
  await import("./desktop.ts");
}
