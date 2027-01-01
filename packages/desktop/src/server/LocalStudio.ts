// Import Node.js Dependencies
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import { newCredentialsBody } from "@jolly-pixel/accounts";
import type { Accounts } from "@jolly-pixel/accounts/node";
import { consoleLogger } from "@jolly-pixel/network/client";
import {
  JollyServer,
  ProjectHosting,
  type FolderFiller,
  type ProjectHost,
  type ProjectList
} from "@jolly-pixel/server/node";
import { StudioFiles } from "@jolly-pixel/studio/node/StudioFiles.ts";

// Import Internal Dependencies
import type {
  ListedProject,
  ServerCall,
  ServerCallResult,
  ServerOptions
} from "../ipc/server.ts";
import { PortFile } from "./PortFile.ts";

// CONSTANTS
const kHost = "127.0.0.1";

export interface LocalStudioParts {
  list: ProjectList;
  host: ProjectHost;
  accounts: Accounts;
  openProject: FolderFiller;
}

export interface OpenedServer {
  server: JollyServer;
  studio: LocalStudio;
  url: URL;
}

export class LocalStudio {
  #list: ProjectList;
  #host: ProjectHost;
  #accounts: Accounts;
  #openProject: FolderFiller;

  constructor(
    parts: LocalStudioParts
  ) {
    this.#list = parts.list;
    this.#host = parts.host;
    this.#accounts = parts.accounts;
    this.#openProject = parts.openProject;
  }

  sessionCookie(): string | null {
    const owner = this.#accounts.owner();

    return owner === null ? null : this.#openSession(owner.id);
  }

  answer(
    call: ServerCall
  ): Promise<ServerCallResult<ServerCall>> {
    switch (call.name) {
      case "list":
        return this.#listed();
      case "add":
        return this.#add(call.root);
      case "create":
        return this.#create(call.root);
      case "forget":
        return this.#host.remove(call.slug);
      case "create-owner":
        return this.#createOwner(call.username, call.password);
      default:
        return call satisfies never;
    }
  }

  async #listed(): Promise<ListedProject[]> {
    const statuses = await this.#host.statuses();

    return statuses.map((status) => {
      return {
        slug: status.slug,
        root: status.root,
        unavailable: status.unavailable
      };
    });
  }

  async #add(
    root: string
  ): Promise<void> {
    await this.#list.add(root);
  }

  async #create(
    root: string
  ): Promise<string> {
    const created = await this.#list.createAt(root, this.#openProject);

    return created.slug;
  }

  async #createOwner(
    username: string,
    password: string
  ): Promise<string> {
    const owner = await this.#accounts.createOwner(
      await newCredentialsBody(username, password)
    );

    return this.#openSession(owner.id);
  }

  #openSession(
    accountId: string
  ): string {
    return this.#accounts.openSession(accountId, false).cookie;
  }
}

export async function openStudioServer(
  options: ServerOptions,
  onProjectsChanged: () => void
): Promise<OpenedServer> {
  const studioRoot = path.dirname(
    fileURLToPath(import.meta.resolve("@jolly-pixel/studio/package.json"))
  );
  const files = new StudioFiles(studioRoot);
  const hosting = ProjectHosting.list(options.state, options.folder);
  const server = await JollyServer.open({
    hosting,
    openProject: (root) => files.openProject(root),
    shell: files.shell,
    backend: {
      ...await files.backendFiles(),
      accounts: {
        masterPassword: randomBytes(32).toString("base64url")
      },
      logger: consoleLogger().setLevel("info")
    }
  });
  hosting.registry.on("changed", onProjectsChanged);

  try {
    return {
      server,
      studio: new LocalStudio({
        list: hosting.registry,
        host: server.projects,
        accounts: server.accounts,
        openProject: (root) => files.openProject(root)
      }),
      url: await new PortFile(options.portFile).listen(
        (port) => server.listen(port, kHost)
      )
    };
  }
  catch (error) {
    await server[Symbol.asyncDispose]();

    throw error;
  }
}
