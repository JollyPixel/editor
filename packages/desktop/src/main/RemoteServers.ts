// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs/promises";

// Import Third-party Dependencies
import { TaskChain } from "@jolly-pixel/utils";
import { writeFileAtomic } from "@openally/atomic-fs";
import * as z from "zod";

// Import Internal Dependencies
import type {
  RemoteServer,
  RemoteServerDraft
} from "../preload/api.ts";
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
  #file: string;
  #servers: Promise<RemoteServer[]> | null = null;
  #saves = new TaskChain();

  constructor(
    file: string
  ) {
    super();
    this.#file = file;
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
    this.#servers ??= readServers(this.#file);

    return this.#servers;
  }

  async #save(
    servers: RemoteServer[]
  ): Promise<void> {
    const text = `${JSON.stringify({
      version: 1,
      servers
    }, null, 2)}\n`;
    await this.#saves.run(() => writeFileAtomic(this.#file, text, {
      mkdir: true
    }));
    this.emit("changed");
  }
}

async function readServers(
  file: string
): Promise<RemoteServer[]> {
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  }
  catch (error) {
    if (isMissing(error)) {
      return [];
    }

    throw error;
  }

  try {
    return kServersSchema.parse(JSON.parse(text)).servers;
  }
  catch (error) {
    throw new RemoteServersError(`"${file}" is not a server list.`, error);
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

function isMissing(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT";
}
