// Import Third-party Dependencies
import {
  ACCOUNTS_URL_PATH,
  AccountsClient,
  AccountsRoutesClient,
  accountSchema,
  type Account
} from "@jolly-pixel/accounts";
import {
  PROJECT_PAGES_PREFIX,
  PROJECTS_PAGE_DIR,
  PROJECTS_ROUTES,
  PROJECTS_URL_PATH,
  projectsReplySchema,
  type ProjectsReply
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { ApiEndpoint } from "../api/ApiEndpoint.ts";
import type { FileDownload } from "../browser/FileDownload.ts";
import {
  PROJECT_DOWNLOAD_LABELS,
  readDownload
} from "../project/readDownload.ts";

export interface ProjectsClientOptions {
  /**
   * @default globalThis.fetch
   */
  fetch?: typeof globalThis.fetch;
  /**
   * Asks for the password of the account signed in to `accounts`, as
   * `ApiEndpointOptions.confirm` does.
   */
  confirm?: (accounts: AccountsRoutesClient<Account>) => Promise<string | null>;
}

export class ProjectsClient {
  static at(
    root: string | URL,
    options: ProjectsClientOptions = {}
  ): ProjectsClient {
    return new ProjectsClient(
      new URL(root),
      options
    );
  }

  readonly projectsPage: URL;
  readonly accounts: AccountsRoutesClient<Account>;

  #root: URL;
  #fetch: typeof globalThis.fetch | undefined;
  #projects: ApiEndpoint;

  constructor(
    root: URL,
    options: ProjectsClientOptions = {}
  ) {
    const { fetch, confirm } = options;
    this.projectsPage = new URL(`${PROJECTS_PAGE_DIR}/`, root);
    this.accounts = new AccountsRoutesClient({
      url: new URL(`.${ACCOUNTS_URL_PATH}`, root),
      fetch
    }, accountSchema);
    this.#root = root;
    this.#fetch = fetch;
    this.#projects = new ApiEndpoint({
      url: new URL(`.${PROJECTS_URL_PATH}`, root),
      fetch,
      confirm: confirm && (() => confirm(this.accounts))
    });
  }

  projectPage(
    slug: string
  ): URL {
    return new URL(
      `.${PROJECT_PAGES_PREFIX}${encodeURIComponent(slug)}/`,
      this.#root
    );
  }

  projectAccounts(
    slug: string
  ): AccountsClient {
    return new AccountsClient({
      url: new URL(`.${ACCOUNTS_URL_PATH}`, this.projectPage(slug)),
      fetch: this.#fetch
    });
  }

  list(): Promise<ProjectsReply> {
    return this.#projects.json(PROJECTS_ROUTES.list, projectsReplySchema);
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

  async archive(
    slug: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.archive, {
      params: {
        slug
      }
    });
  }

  async restoreArchived(
    id: string,
    slug: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.restoreArchived, {
      params: {
        id
      },
      body: {
        slug
      }
    });
  }

  async downloadArchived(
    id: string
  ): Promise<FileDownload> {
    return readDownload(
      await this.#projects.send(PROJECTS_ROUTES.downloadArchived, {
        params: {
          id
        }
      }),
      PROJECT_DOWNLOAD_LABELS
    );
  }

  async removeArchived(
    id: string
  ): Promise<void> {
    await this.#projects.send(PROJECTS_ROUTES.removeArchived, {
      params: {
        id
      }
    });
  }
}
