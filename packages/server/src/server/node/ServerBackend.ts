// Import Node.js Dependencies
import {
  STATUS_CODES,
  type IncomingMessage,
  type Server as HttpServer,
  type ServerResponse
} from "node:http";
import type { Http2SecureServer } from "node:http2";
import type { Duplex } from "node:stream";

// Import Third-party Dependencies
import type { Accounts } from "@jolly-pixel/accounts/node";
import {
  DEFAULT_WEBSOCKET_PATH,
  type Logger
} from "@jolly-pixel/network";
import { HandshakePolicy } from "@jolly-pixel/network/node";
import { splitTarget } from "@openally/servo";

// Import Internal Dependencies
import {
  openServerAccounts,
  type ServerAccountsOptions
} from "../../accounts/node/openServerAccounts.ts";
import type { Middleware } from "../../http/node/Middleware.ts";
import { requestPathname } from "../../http/node/requestPathname.ts";
import { ServerLog } from "../../logging/node/ServerLog.ts";
import { PROJECT_PAGES_PREFIX } from "../../projects/api.ts";
import type { Project } from "../../project/node/Project.ts";
import type { ShellPackages } from "../../project/node/ShellPackages.ts";
import { UnknownProjectError } from "../../projects/node/errors/UnknownProjectError.ts";
import { ProjectUnavailableError } from "../../projects/node/errors/ProjectUnavailableError.ts";
import {
  HostedProjects,
  type ProjectHost
} from "../../projects/node/HostedProjects.ts";
import { leaseUntilClosed } from "../../projects/node/leaseUntilClosed.ts";
import type { ProjectHosting } from "../../projects/node/ProjectHosting.ts";
import { ProjectIndex } from "../../projects/node/ProjectIndex.ts";
import type {
  ProjectLocation,
  ProjectMount
} from "../../projects/node/ProjectMount.ts";
import {
  ProjectBackend,
  type ProjectBackendOptions
} from "./ProjectBackend.ts";
import {
  API_URL_PATH,
  ServerApi,
  type TrustProxy
} from "./ServerApi.ts";

// CONSTANTS
const kNotFoundUpgrade = [
  "HTTP/1.1 404 Not Found",
  "Connection: close",
  "Content-Length: 0",
  "",
  ""
].join("\r\n");

export interface ServerBackendOptions extends Omit<
  ProjectBackendOptions, "accounts" | "restart" | "logger"
> {
  hosting: ProjectHosting;
  /**
   * Opens the project found at a root of the hosting's registry.
   */
  openProject: (root: string) => Promise<Project>;
  /**
   * Packages the served shell was compiled with. A project listing another
   * does not open, and its settings offer to add the ones it lacks. Without
   * it, a project may list any package and is offered none.
   */
  shellPackages?: ShellPackages;
  accounts?: Omit<ServerAccountsOptions, "inMemory" | "logger">;
  /**
   * @default 300
   */
  requestsPerMinute?: number;
  /**
   * Proxies whose `X-Forwarded-For` and `X-Forwarded-Proto` the API believes:
   * `true` for any, or addresses and CIDR ranges.
   * @default false
   */
  trustProxy?: TrustProxy;
  /**
   * Secret of the trusted sign-in route, closed without it.
   * @see ServerApiOptions.trustedSignInSecret
   */
  trustedSignInSecret?: string;
  /**
   * Milliseconds a project stays open with no socket and no request, or
   * `null` to keep it open. In memory, projects stay open.
   * @default DEFAULT_PROJECT_IDLE_MS
   */
  idleMs?: number | null;
  /**
   * Receives every log of the server. The caller disposes what it writes to.
   * @default the logger of a new ServerLog
   */
  logger?: Logger;
}

export interface AttachOptions {
  /**
   * Answers 404 to the upgrades of other paths, which nothing else on the
   * HTTP server handles.
   * @default false
   */
  ownsUpgrades?: boolean;
}

interface ServerBackendParts {
  resources: AsyncDisposableStack;
  accounts: Accounts;
  mount: ProjectMount;
  projects: HostedProjects<ProjectBackend>;
  api: ServerApi;
  hosts: HandshakePolicy;
  logger: Logger;
}

export class ServerBackend implements AsyncDisposable {
  static async open(
    options: ServerBackendOptions
  ): Promise<ServerBackend> {
    const {
      hosting,
      openProject,
      seed,
      accounts: accountsOptions,
      requestsPerMinute,
      trustProxy,
      trustedSignInSecret,
      idleMs,
      projectStorage: configuredStorage,
      logger = new ServerLog().logger,
      ...projectOptions
    } = options;
    const projectStorage = options.inMemory === true ?
      undefined :
      configuredStorage;
    await using opening = new AsyncDisposableStack();
    const accounts = opening.use(await openServerAccounts(hosting.state, {
      ...accountsOptions,
      inMemory: options.inMemory,
      logger
    }));
    const projects = opening.use(new HostedProjects({
      registry: hosting.registry,
      openProject,
      shellPackages: options.shellPackages,
      storage: projectStorage,
      seed,
      idleMs: options.inMemory === true ? null : idleMs,
      forget: async(projectId) => accounts.forgetRealm(projectId),
      start: (project, startOptions) => ProjectBackend.open(project, {
        ...projectOptions,
        ...startOptions,
        projectStorage,
        accounts,
        logger
      }),
      logger
    }));
    await projects.recover();
    const api = opening.use(await ServerApi.open({
      accounts,
      mount: hosting.mount,
      projects,
      index: hosting.mount.home === null ?
        undefined :
        new ProjectIndex({
          projects,
          memberships: (accountId) => accounts.memberships(accountId)
        }),
      requestsPerMinute,
      trustProxy,
      trustedSignInSecret,
      logger
    }));

    if (options.inMemory !== true) {
      projects.startPurge();
    }

    return new ServerBackend({
      resources: opening.move(),
      accounts,
      mount: hosting.mount,
      projects,
      api,
      hosts: new HandshakePolicy({
        allowedHosts: options.allowedHosts
      }),
      logger
    });
  }

  readonly accounts: Accounts;
  readonly middleware: Middleware;

  #resources: AsyncDisposableStack;
  #mount: ProjectMount;
  #projects: HostedProjects<ProjectBackend>;
  #listeners = new DisposableStack();
  #logger: Logger;

  private constructor(
    parts: ServerBackendParts
  ) {
    const { mount, api, hosts } = parts;
    this.#resources = parts.resources;
    this.accounts = parts.accounts;
    this.#mount = mount;
    this.#projects = parts.projects;
    this.#logger = parts.logger;
    this.middleware = (request, response, next) => {
      if (!hosts.admitsHost(request.headers.host ?? "")) {
        sendPlainText(response, 403);

        return;
      }
      const pathname = requestPathname(request);
      const location = mount.locate(pathname);
      if (location === null) {
        if (pathname === "/" && mount.home !== null) {
          redirect(response, mount.home);
        }
        else if (pathname.startsWith(API_URL_PATH)) {
          api.route(request, response);
        }
        else {
          next();
        }
      }
      else if (location.pathname === "") {
        redirectToFolder(request, response, location.slug);
      }
      else if (location.pathname.startsWith(API_URL_PATH)) {
        api.route(request, response);
      }
      else {
        this.#serveProject(location, request, response, next);
      }
    };
  }

  get projects(): ProjectHost {
    return this.#projects;
  }

  attach(
    httpServer: HttpServer | Http2SecureServer,
    options: AttachOptions = {}
  ): void {
    const upgrade = (
      request: IncomingMessage,
      socket: Duplex,
      head: Buffer
    ): void => {
      const location = this.#mount.locate(requestPathname(request));
      if (location?.pathname === DEFAULT_WEBSOCKET_PATH) {
        this.#upgrade(location.slug, request, socket, head);
      }
      else if (options.ownsUpgrades === true) {
        socket.on("error", () => socket.destroy());
        socket.end(kNotFoundUpgrade);
      }
    };
    httpServer.on("upgrade", upgrade);
    this.#listeners.defer(() => httpServer.off("upgrade", upgrade));
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.#listeners.dispose();
    await this.#resources.disposeAsync();
  }

  #serveProject(
    location: ProjectLocation,
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void
  ): void {
    leaseUntilClosed(this.#projects, location.slug, response).then(
      (project) => {
        if (project === null) {
          return;
        }
        request.url = location.pathname +
          splitTarget(request.url ?? "/").search;
        project.middleware(request, response, next);
      },
      (error: unknown) => {
        if (error instanceof UnknownProjectError) {
          sendPlainText(response, 404);
        }
        else if (error instanceof ProjectUnavailableError) {
          sendPlainText(response, 503, error.notice);
        }
        else {
          this.#logger
            .withMetadata({ project: location.slug })
            .withError(error)
            .error("project not served");
          sendPlainText(response, 500);
        }
      }
    );
  }

  #upgrade(
    slug: string,
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer
  ): void {
    socket.on("error", () => socket.destroy());
    this.#projects.acquire(slug).then(
      (lease) => {
        if (socket.destroyed) {
          lease[Symbol.dispose]();

          return;
        }
        socket.once("close", () => lease[Symbol.dispose]());
        lease.project.handleUpgrade(request, socket, head);
      },
      () => socket.end(kNotFoundUpgrade)
    );
  }
}

function redirectToFolder(
  request: IncomingMessage,
  response: ServerResponse,
  slug: string
): void {
  response.statusCode = 308;
  response.setHeader(
    "location",
    `${PROJECT_PAGES_PREFIX}${slug}/${splitTarget(request.url ?? "/").search}`
  );
  response.end();
}

function redirect(
  response: ServerResponse,
  location: string
): void {
  response.statusCode = 302;
  response.setHeader("location", location);
  response.end();
}

function sendPlainText(
  response: ServerResponse,
  status: number,
  text = STATUS_CODES[status]
): void {
  response.statusCode = status;
  response.setHeader("content-type", "text/plain; charset=utf-8");
  response.setHeader("cache-control", "no-store");
  response.setHeader("x-content-type-options", "nosniff");
  response.end(text);
}
