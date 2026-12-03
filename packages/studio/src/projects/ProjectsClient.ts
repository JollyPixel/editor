// Import Third-party Dependencies
import {
  ACCOUNTS_ROUTES,
  ACCOUNTS_URL_PATH,
  AccountsClient,
  credentialsBody
} from "@jolly-pixel/accounts";
import {
  PROJECTS_ROUTES,
  PROJECTS_URL_PATH,
  projectsReplySchema,
  type ProjectsReply
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ApiEndpoint } from "../api/ApiEndpoint.ts";
import { projectPath } from "./projectPage.ts";

export class ProjectsClient {
  static at(
    root: string | URL,
    fetch?: typeof globalThis.fetch
  ): ProjectsClient {
    return new ProjectsClient(
      new URL(root),
      fetch
    );
  }

  #root: URL;
  #fetch: typeof globalThis.fetch | undefined;
  #projects: ApiEndpoint;
  #accounts: ApiEndpoint;

  constructor(
    root: URL,
    fetch?: typeof globalThis.fetch
  ) {
    this.#root = root;
    this.#fetch = fetch;
    this.#projects = new ApiEndpoint({
      url: new URL(`.${PROJECTS_URL_PATH}`, root),
      fetch
    });
    this.#accounts = new ApiEndpoint({
      url: new URL(`.${ACCOUNTS_URL_PATH}`, root),
      fetch
    });
  }

  list(): Promise<ProjectsReply> {
    return this.#projects.json(PROJECTS_ROUTES.list, projectsReplySchema);
  }

  projectAccounts(
    slug: string
  ): AccountsClient {
    return new AccountsClient({
      url: new URL(
        `.${ACCOUNTS_URL_PATH}`,
        new URL(`.${projectPath(slug)}`, this.#root)
      ),
      fetch: this.#fetch
    });
  }

  async create(
    slug: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.create, {
      body: {
        slug
      }
    });
  }

  async import(
    slug: string,
    archive: Blob
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.import, {
      params: {
        slug
      },
      body: archive
    });
  }

  async rename(
    slug: string,
    to: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.rename, {
      params: {
        slug
      },
      body: {
        slug: to
      }
    });
  }

  async remove(
    slug: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.remove, {
      params: {
        slug
      }
    });
  }

  async signIn(
    username: string,
    password: string
  ): Promise<void> {
    await this.#accounts.send(ACCOUNTS_ROUTES.login, {
      body: await credentialsBody(username, password)
    });
  }

  async signOut(): Promise<void> {
    await this.#accounts.send(ACCOUNTS_ROUTES.logout);
  }
}
