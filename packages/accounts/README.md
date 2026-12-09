<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

User accounts and session tokens

## 💃 Getting Started

```bash
$ pnpm add @jolly-pixel/accounts
```

## 👀 Usage example

On the server, one SQLite file holds the accounts, their sessions and the members of every project. Each project opens a realm, which reads the HttpOnly session cookie on every WebSocket upgrade. Your HTTP server serves the [HTTP routes](./docs/Server.md#http-routes) by calling `Accounts` and the realm.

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
  location: ".jollypixel/accounts.db"
});
const realm = accounts.realm("my-project", {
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
  defaultRole: realm.roles.defaultRole,
  auth: realm
});
server.register(realm.extension);

// With Fastify, one route of eight
app.post(`${ACCOUNTS_URL_PATH}${ACCOUNTS_ROUTES.login.path}`, async(request, reply) => {
  const { account, cookie } = await accounts.login(
    credentialsBodySchema.parse(request.body),
    {
      address: request.ip,
      secure: request.protocol === "https",
      headers: request.headers
    }
  );
  reply.header("set-cookie", cookie);

  return {
    account: realm.admit(account.id)
  };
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

- [Accounts](./docs/Accounts.md): usernames, accounts, members, join modes, share links, agent tokens, invitations and errors.
- [Server](./docs/Server.md): `Accounts`, `AccountsRealm`, `ShareLinks`, `AgentTokens`, `Invitations`, `AccountsDatabase`, `SqliteDatabase`, `AvatarImage`, `AccountRoles`, `SessionCookie`, the HTTP routes and the `accounts` room.
- [Client](./docs/Client.md): `AccountsClient`, `AccountsRoutesClient`, `prehashPassword`, `credentialsBody` and `AccountsRoster`.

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
