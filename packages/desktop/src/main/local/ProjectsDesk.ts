// Import Internal Dependencies
import type {
  DesktopCalls,
  ListedProject
} from "../../ipc/pages.ts";
import type { Desk } from "../AppPages.ts";
import { LOCAL_PARTITION } from "../sessions/partitions.ts";
import {
  projectPage,
  type StudioWindows
} from "../windows/StudioWindows.ts";
import type { LocalServer } from "./LocalServer.ts";

export interface FolderPicker {
  existingFolder(): Promise<string | null>;
  newFolder(): Promise<string | null>;
}

export interface ProjectsDeskOptions {
  server: LocalServer;
  folders: FolderPicker;
  windows: Pick<StudioWindows, "open">;
}

export class ProjectsDesk implements Desk<DesktopCalls["projects"]> {
  #server: LocalServer;
  #folders: FolderPicker;
  #windows: Pick<StudioWindows, "open">;

  constructor(
    options: ProjectsDeskOptions
  ) {
    this.#server = options.server;
    this.#folders = options.folders;
    this.#windows = options.windows;
  }

  list(): Promise<ListedProject[]> {
    return this.#server.call({
      name: "list"
    });
  }

  async add(): Promise<void> {
    const root = await this.#folders.existingFolder();
    if (root !== null) {
      await this.#server.call({
        name: "add",
        root
      });
    }
  }

  async create(): Promise<void> {
    const root = await this.#folders.newFolder();
    if (root === null) {
      return;
    }

    const slug = await this.#server.call({
      name: "create",
      root
    });
    await this.open(slug);
  }

  forget(
    slug: string
  ): Promise<void> {
    return this.#server.call({
      name: "forget",
      slug
    });
  }

  open(
    slug: string
  ): Promise<void> {
    return this.#windows.open(
      projectPage(this.#server.signedInUrl(), slug),
      LOCAL_PARTITION
    );
  }
}
