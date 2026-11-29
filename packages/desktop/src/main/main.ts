// Import Node.js Dependencies
import path from "node:path";
import process from "node:process";

// Import Third-party Dependencies
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  session,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions,
  type WebContents
} from "electron";
import {
  PROJECT_PAGES_PREFIX,
  preferenceOverridesSchema
} from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import type {
  AppEvents,
  AppInvokes,
  InvokeMap,
  LocalServerStatus,
  StudioInvokes
} from "../preload/api.ts";
import { AppWindow } from "./AppWindow.ts";
import { cookieDetails } from "./cookieDetails.ts";
import { EditorWindowBounds } from "./EditorWindowBounds.ts";
import { forkServer } from "./forkServer.ts";
import { LocalServer } from "./LocalServer.ts";
import { LocalServerCalls } from "./LocalServerCalls.ts";
import { LogBuffer } from "./LogBuffer.ts";
import {
  LOCAL_PARTITION,
  remotePartition
} from "./navigation.ts";
import { PreferencesStore } from "./PreferencesStore.ts";
import { RemoteServers } from "./RemoteServers.ts";
import { StudioWindows } from "./StudioWindows.ts";
import { openStudioWindow } from "./windows.ts";

// CONSTANTS
const kServerRoot = app.isPackaged ?
  path.join(process.resourcesPath, "server") :
  app.getAppPath();
const kServerEntry = path.join(kServerRoot, "dist", "server", "main.mjs");
const kUserData = app.getPath("userData");
const kProjectsFolder = path.join(app.getPath("documents"), "JollyPixel");
const kNewProjectName = "New project";
const kIdSchema = z.string().min(1);
const kTextSchema = z.string();
const kDraftSchema = z.object({
  label: z.string(),
  url: z.string()
});

type InvokeHandler<TInvokes extends InvokeMap<TInvokes>> = <
  TChannel extends keyof TInvokes & string
>(
  channel: TChannel,
  listener: (
    event: IpcMainInvokeEvent,
    ...args: unknown[]
  ) =>
    | ReturnType<TInvokes[TChannel]>
    | Promise<ReturnType<TInvokes[TChannel]>>
) => void;

const logs = new LogBuffer();
const localServer = new LocalServer({
  spawn: () => forkServer(kServerEntry, {
    state: path.join(kUserData, "server"),
    folder: kProjectsFolder,
    portFile: path.join(kUserData, "local-server.json")
  }, (stream, chunk) => logs.write(stream, chunk)),
  signIn: (url, sessionCookie) => signInLocal(url, sessionCookie)
});
const localCalls = new LocalServerCalls(localServer);
const remoteServers = new RemoteServers(path.join(kUserData, "servers.json"));
const preferences = new PreferencesStore(
  path.join(kUserData, "preferences.json")
);
const editorWindowBounds = new EditorWindowBounds(
  path.join(kUserData, "editor-window.json")
);
const studioWindows = new StudioWindows(
  (url) => openStudioWindow(url, choosePartition(url), editorWindowBounds)
);
const appPages = new Set<WebContents>();
const handle = invokeHandler<AppInvokes>(
  (sender) => appPages.has(sender)
);
const handleStudio = invokeHandler<StudioInvokes>(
  (sender) => !appPages.has(sender)
);
const connectionsWindow = new AppWindow({
  page: "connections",
  title: "JollyPixel",
  width: 560,
  height: 520
}, registerAppPage);
const serverWindow = new AppWindow({
  page: "server",
  title: "Local server",
  width: 820,
  height: 560
}, (window) => {
  registerAppPage(window);
  hideOnClose(window);
});
let quitting = false;
let serverStopped = false;

localServer.on("status", (status) => {
  logs.note(statusNote(status));
  broadcast("local-server:status-changed", status);
});
localCalls.on("projects-changed", () => broadcast("projects:changed"));
remoteServers.on("changed", () => broadcast("remotes:changed"));
logs.on("line", (line) => broadcast("logs:line", line));

handle("local-server:start", () => localServer.start());
handle("local-server:stop", () => localServer.stop());
handle("local-server:status", () => localServer.status);
handle("local-server:open", () => studioWindows.open(localUrl()));
handle("local-server:open-window", () => serverWindow.show());
handle("local-server:create-owner", (_event, username, password) => createOwner(
  kTextSchema.parse(username),
  kTextSchema.parse(password)
));
handle("logs:read", () => logs.lines());
handle("projects:list", () => localCalls.call({
  name: "list"
}));
handle("projects:add", (event) => addProject(event));
handle("projects:create", (event) => createProject(event));
handle("projects:forget", (_event, slug) => localCalls.call({
  name: "forget",
  slug: kIdSchema.parse(slug)
}));
handle("projects:open", (_event, slug) => studioWindows.open(
  projectUrl(kIdSchema.parse(slug))
));
handle("remotes:list", () => remoteServers.list());
handle("remotes:add", (_event, draft) => remoteServers.add(
  kDraftSchema.parse(draft)
));
handle("remotes:update", (_event, id, draft) => remoteServers.update(
  kIdSchema.parse(id),
  kDraftSchema.parse(draft)
));
handle("remotes:remove", (_event, id) => removeRemote(kIdSchema.parse(id)));
handle("remotes:open", async(_event, id) => studioWindows.open(
  (await remoteServers.address(kIdSchema.parse(id))).toURL()
));
handleStudio("preferences:read", () => preferences.read());
handleStudio("preferences:write", (_event, scope, overrides) => preferences.write(
  kIdSchema.parse(scope),
  preferenceOverridesSchema.parse(overrides)
));

app.on("browser-window-created", (_event, window) => {
  window.on("closed", quitWhenNothingShows);
});
app.on("before-quit", (event) => {
  quitting = true;
  if (serverStopped) {
    return;
  }

  event.preventDefault();
  void localServer.stop().finally(() => {
    serverStopped = true;
    app.quit();
  });
});

void Promise.all([
  app.whenReady(),
  editorWindowBounds.load()
]).then(() => {
  Menu.setApplicationMenu(applicationMenu());
  connectionsWindow.show();
});

function registerAppPage(
  window: BrowserWindow
): void {
  const contents = window.webContents;
  appPages.add(contents);
  window.on("closed", () => appPages.delete(contents));
}

function hideOnClose(
  window: BrowserWindow
): void {
  window.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      window.hide();
      quitWhenNothingShows();
    }
  });
}

function quitWhenNothingShows(): void {
  const showing = BrowserWindow.getAllWindows().some(
    (window) => !window.isDestroyed() && window.isVisible()
  );
  if (!showing) {
    app.quit();
  }
}

function applicationMenu(): Menu {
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
          click: () => connectionsWindow.show()
        },
        {
          label: "Local server",
          click: () => serverWindow.show()
        },
        { type: "separator" },
        { role: "minimize" },
        { role: "close" }
      ]
    }
  ];

  return Menu.buildFromTemplate(template);
}

async function addProject(
  event: IpcMainInvokeEvent
): Promise<void> {
  const picked = await dialog.showOpenDialog(senderWindow(event), {
    title: "Add a project folder",
    defaultPath: kProjectsFolder,
    properties: ["openDirectory"]
  });
  const [root] = picked.filePaths;
  if (!picked.canceled && root !== undefined) {
    await localCalls.call({
      name: "add",
      root
    });
  }
}

async function createProject(
  event: IpcMainInvokeEvent
): Promise<void> {
  const picked = await dialog.showSaveDialog(senderWindow(event), {
    title: "Create a project",
    buttonLabel: "Create",
    defaultPath: path.join(kProjectsFolder, kNewProjectName),
    properties: ["createDirectory"]
  });
  if (picked.canceled || picked.filePath === "") {
    return;
  }

  const slug = await localCalls.call({
    name: "create",
    root: path.resolve(picked.filePath)
  });
  await studioWindows.open(projectUrl(slug));
}

async function createOwner(
  username: string,
  password: string
): Promise<void> {
  const sessionCookie = await localCalls.call({
    name: "create-owner",
    username,
    password
  });
  await localServer.claim(sessionCookie);
}

async function signInLocal(
  url: URL,
  sessionCookie: string
): Promise<void> {
  await session.fromPartition(LOCAL_PARTITION).cookies.set(
    cookieDetails(url, sessionCookie)
  );
}

async function removeRemote(
  id: string
): Promise<void> {
  const orphaned = await remoteServers.remove(id);
  if (orphaned !== null) {
    const forgotten = session.fromPartition(remotePartition(orphaned));
    await forgotten.clearStorageData();
    await forgotten.clearCache();
  }
}

function statusNote(
  status: LocalServerStatus
): string {
  switch (status.state) {
    case "stopped":
      return "The local server stopped.";
    case "starting":
      return "Starting the local server.";
    case "running":
      return `The local server listens on ${status.url}`;
    case "stopping":
      return "Stopping the local server.";
    case "failed":
      return `The local server failed. ${status.message}`;
    default:
      return status satisfies never;
  }
}

function senderWindow(
  event: IpcMainInvokeEvent
): BrowserWindow {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window === null) {
    throw new Error("The window asking is gone.");
  }

  return window;
}

function localUrl(): URL {
  const status = localServer.status;
  if (status.state !== "running") {
    throw new Error("The local server is not running.");
  }
  if (!status.owner) {
    throw new Error("Create the owner of the local server first.");
  }

  return new URL(status.url);
}

function projectUrl(
  slug: string
): URL {
  return new URL(
    `.${PROJECT_PAGES_PREFIX}${encodeURIComponent(slug)}/`,
    localUrl()
  );
}

function choosePartition(
  url: URL
): string {
  const status = localServer.status;
  const local = status.state === "running" &&
    new URL(status.url).origin === url.origin;

  return local ? LOCAL_PARTITION : remotePartition(url.origin);
}

function broadcast<TChannel extends keyof AppEvents>(
  channel: TChannel,
  ...payload: AppEvents[TChannel]
): void {
  for (const contents of appPages) {
    contents.send(channel, ...payload);
  }
}

function invokeHandler<TInvokes extends InvokeMap<TInvokes>>(
  answers: (sender: WebContents) => boolean
): InvokeHandler<TInvokes> {
  return (channel, listener) => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!answers(event.sender)) {
        throw new Error(`"${event.sender.getURL()}" cannot call "${channel}".`);
      }

      return listener(event, ...args);
    });
  };
}
