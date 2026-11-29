// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { JsonFile } from "../../common/JsonFile.ts";
import type {
  RemoteServer,
  RemoteServerDraft
} from "../../ipc/pages.ts";
import { RemoteServersError } from "./errors/RemoteServersError.ts";
import { ServerAddress } from "./ServerAddress.ts";

// CONSTANTS
const kLabelMaxLength = 80;
const kServersSchema = z.object({
  version: z.literal(1),
  servers: z.array(z.object({
    id: z.string(),
    label: z.string(),
    url: z.string()
  }))
});

export type OrphanedOrigin = string | null;

interface RemoteServersEvents {
  changed: [];
}

export class RemoteServers extends EventEmitter<RemoteServersEvents> {
  #file: JsonFile<z.infer<typeof kServersSchema>>;
  #servers: Promise<RemoteServer[]> | null = null;

  constructor(
    path: string
  ) {
    super();
    this.#file = new JsonFile(path, kServersSchema);
  }

  async list(): Promise<RemoteServer[]> {
    const servers = await this.#loaded();

    return servers.map((server) => {
      return {
        ...server
      };
    });
  }

  async address(
    id: string
  ): Promise<ServerAddress> {
    const server = findServer(await this.#loaded(), id);

    return ServerAddress.parse(server.url);
  }

  async add(
    draft: RemoteServerDraft
  ): Promise<RemoteServer> {
    const servers = await this.#loaded();
    const server = {
      id: randomUUID(),
      ...checked(servers, draft, null)
    };
    servers.push(server);
    await this.#save(servers);

    return {
      ...server
    };
  }

  async update(
    id: string,
    draft: RemoteServerDraft
  ): Promise<RemoteServer> {
    const servers = await this.#loaded();
    const index = servers.indexOf(findServer(servers, id));
    const server = {
      id,
      ...checked(servers, draft, id)
    };
    servers[index] = server;
    await this.#save(servers);

    return {
      ...server
    };
  }

  async remove(
    id: string
  ): Promise<OrphanedOrigin> {
    const servers = await this.#loaded();
    const server = findServer(servers, id);
    servers.splice(servers.indexOf(server), 1);
    await this.#save(servers);
    const { origin } = ServerAddress.parse(server.url);

    return servers.some(
      (saved) => ServerAddress.parse(saved.url).origin === origin
    ) ? null : origin;
  }

  #loaded(): Promise<RemoteServer[]> {
    this.#servers ??= this.#file.read().then(
      (stored) => stored?.servers ?? []
    );

    return this.#servers;
  }

  async #save(
    servers: RemoteServer[]
  ): Promise<void> {
    await this.#file.write({
      version: 1,
      servers
    });
    this.emit("changed");
  }
}

function findServer(
  servers: RemoteServer[],
  id: string
): RemoteServer {
  const server = servers.find((saved) => saved.id === id);
  if (server === undefined) {
    throw new RemoteServersError("This server is no longer saved.");
  }

  return server;
}

function checked(
  servers: RemoteServer[],
  draft: RemoteServerDraft,
  id: string | null
): RemoteServerDraft {
  const label = draft.label.trim();
  if (label === "" || label.length > kLabelMaxLength) {
    throw new RemoteServersError(
      `A server label holds 1 to ${kLabelMaxLength} characters.`
    );
  }
  const url = ServerAddress.parse(draft.url).href;
  if (servers.some((saved) => saved.url === url && saved.id !== id)) {
    throw new RemoteServersError(`"${url}" is already saved.`);
  }

  return {
    label,
    url
  };
}
