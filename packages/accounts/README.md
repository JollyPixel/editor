<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

User accounts and session tokens

## 💃 Getting Started

```bash
$ pnpm add @jolly-pixel/accounts
```

## 👀 Usage example

On the server, one SQLite file holds the users and their sessions. Your HTTP server serves the [HTTP routes](./docs/Server.md#http-routes) by calling `Accounts`, which mints the HttpOnly session cookie, and the network server reads that cookie on every WebSocket upgrade.

```ts
import { Server } from "@jolly-pixel/network";
import {
  ACCOUNTS_ROUTES,
  ACCOUNTS_URL_PATH,
  credentialsBodySchema
} from "@jolly-pixel/accounts";
import {
  Accounts,
  AccountRoles
} from "@jolly-pixel/accounts/node";

const accounts = await Accounts.open({
  location: ".jollypixel/accounts.db",
  roles: new AccountRoles({
    roles: [
      "member",
      "spectator"
    ],
    defaultRole: "spectator"
  })
});

const server = new Server({
  rights: {
    admin: {
      "*": "write"
    },
    member: {
      "*": "write"
    },
    spectator: {
      "*": "read"
    }
  },
  defaultRole: accounts.roles.defaultRole,
  auth: accounts
});
server.register(accounts.extension);

// With Fastify, one route of six
app.post(`${ACCOUNTS_URL_PATH}${ACCOUNTS_ROUTES.login.path}`, async(request, reply) => {
  const { account, cookie } = await accounts.login(
    credentialsBodySchema.parse(request.body),
    {
      address: request.ip,
      secure: request.protocol === "https",
      headers: request.headers
    }
  );

  return reply.header("set-cookie", cookie).send({ account });
});
```

In the browser, the client signs in and the socket carries the cookie on its own.

```ts
import {
  AccountsClient,
  AccountsRoster
} from "@jolly-pixel/accounts";
import { Client } from "@jolly-pixel/network/client";

const accounts = new AccountsClient({
  url: new URL("api/accounts/", document.baseURI)
});
const account = await accounts.me() ?? await accounts.login(
  "alice",
  "correct horse"
);

const client = new Client({
  profile: {
    username: account.username
  }
});
const roster = AccountsRoster.join(client);
```

## 📚 API

- [Accounts](./docs/Accounts.md): usernames, roles and the stored accounts.
- [Server](./docs/Server.md): `Accounts`, `AccountsDatabase`, `AccountRoles`, `SessionCookie`, the HTTP routes and the `accounts` room.
- [Client](./docs/Client.md): `AccountsClient`, `AccountsRoutesClient`, `prehashPassword` and `AccountsRoster`.

> [!NOTE]
> The package entrypoint is safe to import from browser code. Everything that
> touches SQLite or `node:crypto` lives under `@jolly-pixel/accounts/node`.

## ✨ Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/accounts test
$ pnpm run lint
```

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../CONTRIBUTING.md
