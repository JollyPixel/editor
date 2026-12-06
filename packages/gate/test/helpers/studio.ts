// Import Node.js Dependencies
import { once } from "node:events";
import {
  createServer,
  type Server
} from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

// Import Third-party Dependencies
import type { JoinMode } from "@jolly-pixel/accounts";
import {
  INVITATIONS_URL_PATH,
  createdInvitationReplySchema
} from "@jolly-pixel/server";
import {
  DEFAULT_ACCESS,
  Project
} from "@jolly-pixel/server/node";
import {
  listenBackend,
  type ServedBackend
} from "@jolly-pixel/server/testing";

// Import Internal Dependencies
import { StudioSignIn } from "../../src/index.ts";

// CONSTANTS
export const OWNER = "Alice";
export const INVITED_PROJECT = "/p/invited/";
export const TRUSTED_SECRET = "s".repeat(32);

export interface ServedStudio extends AsyncDisposable {
  backend: ServedBackend;
  /**
   * Signs in through a relay that serves the studio at the root and under
   * `INVITED_PROJECT`, and answers `not-found` for any other project.
   */
  signIn: StudioSignIn;
  trustedSignIn(username: string): Promise<Response>;
  invite(role: string, email?: string): Promise<string>;
}

export async function serveStudio(
  join: JoinMode = "open"
): Promise<ServedStudio> {
  const project = await Project.open(
    path.join(import.meta.dirname, "..", "project"),
    {
      inMemory: true,
      packages: {
        searchFolders: []
      },
      template: {
        version: 1,
        editors: [],
        kinds: {},
        access: DEFAULT_ACCESS
      }
    }
  );
  const backend = await listenBackend(project, {
    join,
    trustedSignInSecret: TRUSTED_SECRET
  });
  const owner = backend.browser();
  await owner.client.register(OWNER, "p".repeat(43));
  const relay = await listenRelay(backend.url);

  return {
    backend,
    signIn: new StudioSignIn({
      studioUrl: relay.url,
      secret: TRUSTED_SECRET,
      publicUrl: new URL("http://studio.test/")
    }),
    trustedSignIn: (username) => fetch(new URL("trusted", backend.accountsUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${TRUSTED_SECRET}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ username })
    }),
    async invite(role, email) {
      const response = await owner.fetch(new URL(`.${INVITATIONS_URL_PATH}`, backend.url), {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ role, email })
      });

      return createdInvitationReplySchema.parse(await response.json()).token;
    },
    async [Symbol.asyncDispose]() {
      relay.server.close();
      await backend[Symbol.asyncDispose]();
    }
  };
}

async function listenRelay(
  studioUrl: URL
): Promise<{ server: Server; url: URL; }> {
  const server = createServer(async(request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(chunk as Buffer);
    }
    const incoming = new URL(request.url ?? "/", "http://relay.invalid");
    if (
      incoming.pathname.startsWith("/p/") &&
      !incoming.pathname.startsWith(INVITED_PROJECT)
    ) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ code: "not-found", message: "no such project" }));

      return;
    }
    const target = new URL(studioUrl);
    target.pathname = incoming.pathname.replace(INVITED_PROJECT, "/");
    target.search = incoming.search;
    const headers = new Headers();
    for (const name of ["authorization", "content-type", "x-forwarded-proto"]) {
      const value = request.headers[name];
      if (typeof value === "string") {
        headers.set(name, value);
      }
    }
    const answer = await fetch(target, {
      method: request.method,
      headers,
      body: chunks.length === 0 ? undefined : Buffer.concat(chunks)
    });
    response.writeHead(answer.status, {
      "content-type": answer.headers.get("content-type") ?? "application/json",
      "set-cookie": answer.headers.getSetCookie()
    });
    response.end(Buffer.from(await answer.arrayBuffer()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  return {
    server,
    url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
  };
}
