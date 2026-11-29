// Import Node.js Dependencies
import process from "node:process";

// Import Third-party Dependencies
import {
  Menu,
  type MenuItemConstructorOptions
} from "electron";

// Import Internal Dependencies
import type { AppWindow } from "./AppWindow.ts";

export interface MenuWindows {
  connections: AppWindow;
  server: AppWindow;
}

export function applicationMenu(
  windows: MenuWindows
): Menu {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === "darwin" ? [{ role: "appMenu" as const }] : []),
    { role: "fileMenu" },
    { role: "editMenu" },
    { role: "viewMenu" },
    {
      label: "Window",
      submenu: [
        {
          label: "Connections",
          click: () => windows.connections.show()
        },
        {
          label: "Local server",
          click: () => windows.server.show()
        },
        { type: "separator" },
        { role: "minimize" },
        { role: "close" }
      ]
    }
  ];

  return Menu.buildFromTemplate(template);
}
