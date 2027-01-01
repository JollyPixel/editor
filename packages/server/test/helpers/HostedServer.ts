// Import Node.js Dependencies
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import {
  ACCOUNTS_URL_PATH,
  AccountsClient,
  AccountsRoutesClient,
  accountSchema,
  type Account
} from "@jolly-pixel/accounts";
import {
  readAssetArchive,
  type AssetArchive
} from "@jolly-pixel/asset-server";
import type { Logger } from "@jolly-pixel/network";

// Import Internal Dependencies
import { NO_SHELL_PREFERENCES } from "#src/preferences/PreferenceScopes.ts";
import { PROJECT_URL_PATH } from "#src/project/api.ts";
import { ManifestRoute } from "#src/project/node/ManifestRoute.ts";
import { Project } from "#src/project/node/Project.ts";
import { PROJECT_MANIFEST_FILE } from "#src/project/ProjectManifest.ts";
import {
  PROJECTS_URL_PATH,
  projectsReplySchema,
  type ProjectsReply
} from "#src/projects/api.ts";
import { ProjectHosting } from "#src/projects/node/ProjectHosting.ts";
import { JollyServer } from "#src/server/node/JollyServer.ts";
import type { ProjectStorage } from "#src/storage/node/ProjectStorage.ts";
import {
  browser,
  confirmedFetch,
  type Browser
} from "#src/testing.ts";
import { recordingLogger } from "./recordingLogger.ts";
import { TempFolder } from "./tempFolder.ts";
import {
  FIRST_PARTY_PACKAGES,
  TEST_PROJECT_FILE,
  openTestProject,
  testSeed
} from "./testProject.ts";

// CONSTANTS
export const SHELL_HTML = "<!DOCTYPE html><title>JollyPixel Studio</title>";
export const EDITOR_HTML = "<!doctype html><html><head>" +
  "<script type=\"module\" src=\"./assets/index.js\"></script>" +
  "</head><body></body></html>";
export const MAP_EDITOR = "@jolly-pixel/editor.voxel-map";
export const MAP_KINDS = "@jolly-pixel/asset.voxel-map";

export type TestHosting = "folder" | "list" | "single";

export interface HostedServerOptions {
  projects?: Record<string, Record<string, unknown>>;
  files?: Record<string, unknown>;
  allowedHosts?: string[];
  trustedSignInSecret?: string;
  /**
   * @default "folder"
   */
  hosting?: TestHosting;
  /**
   * @default true
   */
  inMemory?: boolean;
  projectStorage?: ProjectStorage;
  logger?: Logger;
}

export interface HostedAccount extends Browser {
  confirmed: Pick<Browser, "fetch">;
  at(slug: string, invitation?: string): AccountsClient;
}

export interface RootVisitor extends Pick<Browser, "fetch"> {
  client: AccountsRoutesClient<Account>;
}

export class HostedServer implements AsyncDisposable {
  static async open(
    options: HostedServerOptions = {}
  ): Promise<HostedServer> {
    const {
      projects = { castle: {} },
      files = {},
      allowedHosts,
      trustedSignInSecret,
      hosting = "folder",
      inMemory = true,
      projectStorage,
      logger = recordingLogger().logger
    } = options;
    const folder = await TempFolder.create();
    await fs.mkdir(folder.join("projects"));
    for (const [slug, data] of Object.entries(projects)) {
      await folder.writeProject(`projects/${slug}`, {
        id: randomUUID(),
        editors: [MAP_EDITOR],
        kinds: {
          [MAP_KINDS]: {}
        },
        access: {
          join: "open"
        },
        ...data
      });
    }
    for (const [name, content] of Object.entries({
      "shell/index.html": SHELL_HTML,
      "shell/editors/voxel-map/index.html": EDITOR_HTML,
      [`shell/${PROJECT_MANIFEST_FILE}`]: new ManifestRoute(await openTestProject()).source,
      ...files
    })) {
      await folder.write(name, content);
    }
    const server = await JollyServer.open({
      hosting: await openHosting(hosting, folder, Object.keys(projects)),
      openProject: (root) => Project.open(root, {
        packages: FIRST_PARTY_PACKAGES,
        template: TEST_PROJECT_FILE
      }),
      shell: folder.join("shell"),
      allowedHosts,
      backend: {
        inMemory,
        projectStorage,
        trustedSignInSecret,
        seed: await testSeed(),
        preferences: NO_SHELL_PREFERENCES,
        logger
      }
    });

    return new HostedServer(folder, server, await server.listen(0, "127.0.0.1"), hosting === "single");
  }

  readonly url: URL;
  readonly folder: TempFolder;
  readonly studio: JollyServer;
  #single: boolean;

  constructor(
    folder: TempFolder,
    server: JollyServer,
    url: URL,
    single: boolean
  ) {
    this.folder = folder;
    this.url = url;
    this.studio = server;
    this.#single = single;
  }

  get projectsUrl(): URL {
    return new URL(PROJECTS_URL_PATH, this.url);
  }

  projectUrl(
    path: string,
    slug = "castle"
  ): URL {
    return new URL(this.#single ? path : `/p/${slug}${path}`, this.url);
  }

  rootVisitor(): RootVisitor {
    const url = new URL(ACCOUNTS_URL_PATH, this.url);
    const { fetch } = browser(url);

    return {
      fetch,
      client: new AccountsRoutesClient({ url, fetch }, accountSchema)
    };
  }

  async signedIn(
    username = "Alice",
    slug?: string
  ): Promise<HostedAccount> {
    const account = browser(this.projectUrl(ACCOUNTS_URL_PATH, slug));
    await account.client.register(username, "correct horse");
    const root = new AccountsRoutesClient({
      url: new URL(ACCOUNTS_URL_PATH, this.url),
      fetch: account.fetch
    }, accountSchema);

    return {
      ...account,
      confirmed: {
        fetch: confirmedFetch({
          client: root,
          fetch: account.fetch
        }, "correct horse")
      },
      at: (other, invitation) => new AccountsClient({
        url: this.projectUrl(ACCOUNTS_URL_PATH, other),
        fetch: account.fetch,
        invitation
      })
    };
  }

  async listed(
    account: Pick<Browser, "fetch"> = globalThis
  ): Promise<ProjectsReply> {
    const response = await account.fetch(this.projectsUrl);

    return projectsReplySchema.parse(await response.json());
  }

  async archive(
    account: Browser,
    slug?: string
  ): Promise<AssetArchive> {
    const response = await account.fetch(this.projectUrl(`${PROJECT_URL_PATH}archive`, slug));
    assert.equal(response.status, 200);

    return readAssetArchive(new Uint8Array(await response.arrayBuffer())).unwrap();
  }

  close(): Promise<void> {
    return this.studio[Symbol.asyncDispose]();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close();
    await this.folder[Symbol.asyncDispose]();
  }
}

async function openHosting(
  hosting: TestHosting,
  folder: TempFolder,
  slugs: string[]
): Promise<ProjectHosting> {
  switch (hosting) {
    case "folder":
      return ProjectHosting.folder(folder.join("projects"));
    case "single":
      return ProjectHosting.single(folder.join("projects", "castle"));
    case "list": {
      const list = ProjectHosting.list(folder.join("state"), folder.join("projects"));
      for (const slug of slugs) {
        await list.registry.add(folder.join("projects", slug));
      }

      return list;
    }
  }
}
