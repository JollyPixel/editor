// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  BrowserWindow,
  dialog,
  type OpenDialogOptions,
  type SaveDialogOptions
} from "electron";

// Import Internal Dependencies
import type { FolderPicker } from "./ProjectsDesk.ts";

// CONSTANTS
const kNewProjectName = "New project";

export function folderPicker(
  projectsFolder: string
): FolderPicker {
  return {
    async existingFolder() {
      const picked = await showOpenDialog({
        title: "Add a project folder",
        defaultPath: projectsFolder,
        properties: ["openDirectory"]
      });
      const [root] = picked.filePaths;

      return picked.canceled || root === undefined ? null : root;
    },
    async newFolder() {
      const picked = await showSaveDialog({
        title: "Create a project",
        buttonLabel: "Create",
        defaultPath: path.join(projectsFolder, kNewProjectName),
        properties: ["createDirectory"]
      });

      return picked.canceled || picked.filePath === "" ?
        null :
        path.resolve(picked.filePath);
    }
  };
}

function showOpenDialog(
  options: OpenDialogOptions
): Promise<Electron.OpenDialogReturnValue> {
  const parent = BrowserWindow.getFocusedWindow();

  return parent === null ?
    dialog.showOpenDialog(options) :
    dialog.showOpenDialog(parent, options);
}

function showSaveDialog(
  options: SaveDialogOptions
): Promise<Electron.SaveDialogReturnValue> {
  const parent = BrowserWindow.getFocusedWindow();

  return parent === null ?
    dialog.showSaveDialog(options) :
    dialog.showSaveDialog(parent, options);
}
