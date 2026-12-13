// Import Node.js Dependencies
import path from "node:path";
import process from "node:process";
import { format } from "node:util";

// Import Third-party Dependencies
import {
  app,
  ipcMain,
  Menu,
  session
} from "electron";
import { errorMessage } from "@jolly-pixel/utils";
import {
  updateElectronApp,
  UpdateSourceType
} from "update-electron-app";

// Import Internal Dependencies
import { AppLifecycle } from "./AppLifecycle.ts";
import { AppPages } from "./AppPages.ts";
import { GolemLauncher } from "./golem/GolemLauncher.ts";
import { folderPicker } from "./local/folderPicker.ts";
import { forkServer } from "./local/fork.ts";
import {
  LocalServer,
  statusNote
} from "./local/LocalServer.ts";
import { LogBuffer } from "./local/LogBuffer.ts";
import { ProjectsDesk } from "./local/ProjectsDesk.ts";
import { PreferencesStore } from "./PreferencesStore.ts";
import { RemoteServers } from "./remotes/RemoteServers.ts";
import { RemotesDesk } from "./remotes/RemotesDesk.ts";
import { cookieDetails } from "./sessions/cookieDetails.ts";
import {
  LOCAL_PARTITION,
  remotePartition
} from "./sessions/partitions.ts";
import { showAppIcon } from "./windows/appIcon.ts";
import { AppWindow } from "./windows/AppWindow.ts";
import { EditorWindowBounds } from "./windows/EditorWindowBounds.ts";
import { FrameMenu } from "./windows/FrameMenu.ts";
import { applicationMenu } from "./windows/menu.ts";
import { electronStudioDesktop } from "./windows/studioDesktop.ts";
import { studioWindowFactory } from "./windows/StudioWindow.ts";
import { StudioWindows } from "./windows/StudioWindows.ts";

// CONSTANTS
const kServerRoot = app.isPackaged ?
  path.join(process.resourcesPath, "server") :
  app.getAppPath();
const kServerEntry = path.join(kServerRoot, "dist", "server", "main.mjs");
const kUserData = app.getPath("userData");
const kProjectsFolder = path.join(app.getPath("documents"), "JollyPixel");
const kReleasesRepository = "JollyPixel/desktop";

const logs = new LogBuffer();
updateElectronApp({
  updateSource: {
    type: UpdateSourceType.ElectronPublicUpdateService,
    repo: kReleasesRepository
  },
  updateInterval: "1 hour",
  logger: {
    log: noteUpdate,
    info: noteUpdate,
    warn: noteUpdate,
    error: noteUpdate
  }
});
const golemLauncher = new GolemLauncher({
  folder: path.join(kUserData, "golem"),
  runtime: process.execPath,
  modules: path.join(kServerRoot, "node_modules")
});
const golemInstalled = golemLauncher.install();
golemInstalled.catch((error) => {
  logs.note(`The golem launcher could not be installed. ${errorMessage(error)}`);
});
const localServer = new LocalServer({
  spawn: () => forkServer(kServerEntry, {
    state: path.join(kUserData, "server"),
    folder: kProjectsFolder,
    portFile: path.join(kUserData, "local-server.json")
  }, (stream, chunk) => logs.write(stream, chunk)),
  signIn: (url, setCookie) => session.fromPartition(LOCAL_PARTITION)
    .cookies.set(cookieDetails(url, setCookie))
});
const remoteServers = new RemoteServers(path.join(kUserData, "servers.json"));
const preferences = new PreferencesStore(
  path.join(kUserData, "preferences.json")
);
const editorWindowBounds = new EditorWindowBounds(
  path.join(kUserData, "editor-window.json")
);
const studioWindows = new StudioWindows(
  studioWindowFactory(electronStudioDesktop(), editorWindowBounds)
);
const pages = new AppPages(ipcMain);
const lifecycle = new AppLifecycle(() => localServer.stop());
const connectionsWindow = new AppWindow({
  page: "connections",
  title: "JollyPixel",
  width: 560,
  height: 520
}, (window) => pages.register(window));
const serverWindow = new AppWindow({
  page: "server",
  title: "Local server",
  width: 820,
  height: 560
}, (window) => {
  pages.register(window);
  lifecycle.hideOnClose(window);
});
const frameMenu = new FrameMenu({
  connections: connectionsWindow,
  server: serverWindow,
  quit: () => app.quit()
});

localServer.on("status", (status) => {
  logs.note(statusNote(status));
  pages.broadcast("localServer", "status", status);
});
localServer.on("projects-changed", () => pages.broadcast("projects", "changed"));
remoteServers.on("changed", () => pages.broadcast("remotes", "changed"));
logs.on("line", (line) => pages.broadcast("logs", "line", line));

pages.serve("localServer", {
  start: () => localServer.start(),
  stop: () => localServer.stop(),
  status: () => localServer.status,
  open: () => studioWindows.open(localServer.signedInUrl(), LOCAL_PARTITION),
  openWindow: () => serverWindow.show(),
  createOwner: (username, password) => localServer.createOwner(
    username,
    password
  )
});
pages.serve("logs", {
  read: () => logs.lines()
});
pages.serve("projects", new ProjectsDesk({
  server: localServer,
  folders: folderPicker(kProjectsFolder),
  windows: studioWindows
}));
pages.serve("remotes", new RemotesDesk({
  servers: remoteServers,
  windows: studioWindows,
  forgetSession: async(origin) => {
    const remote = session.fromPartition(remotePartition(origin));
    await remote.clearStorageData();
    await remote.clearCache();
  }
}));
pages.serveStudio("preferences", preferences);
pages.serveStudio("golem", {
  commandLine: () => golemInstalled.then(() => golemLauncher.commandLine())
});
pages.serveAnyPage("frame", (sender) => frameMenu.pageDesk(sender));

void Promise.all([
  app.whenReady(),
  editorWindowBounds.load()
]).then(() => {
  showAppIcon(app);
  Menu.setApplicationMenu(applicationMenu({
    connections: connectionsWindow,
    server: serverWindow
  }));
  connectionsWindow.show();
});

function noteUpdate(
  ...args: unknown[]
): void {
  logs.note(format(...args));
}
