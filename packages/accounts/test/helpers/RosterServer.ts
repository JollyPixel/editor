// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  Server,
  type RightsMap
} from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  AccountsRoster,
  type AccountsRosterOptions
} from "#src/index.ts";
import type { AccountsRealm } from "#src/node.ts";

export interface RosterServerOptions {
  revocations?: boolean;
  rights?: RightsMap;
}

export class RosterServer implements AsyncDisposable {
  #joining: string[] = [];
  #clients: Client[] = [];
  #server: Server;
  #loopback: LoopbackTransport;

  constructor(
    realm: AccountsRealm,
    options: RosterServerOptions = {}
  ) {
    const { revocations = true, rights } = options;
    this.#server = new Server({
      rights,
      auth: {
        authenticate: () => {
          return {
            subject: this.#joining.shift() ?? "",
            role: "spectator"
          };
        },
        watchRevocations: revocations ?
          (listener) => realm.watchRevocations(listener) :
          undefined
      }
    });
    this.#server.register(realm.extension);
    this.#loopback = new LoopbackTransport({ server: this.#server });
  }

  async connect(
    accountId: string,
    options?: AccountsRosterOptions
  ): Promise<AccountsRoster> {
    this.#joining.push(accountId);
    const client = new Client({
      socket: () => this.#loopback.connect(),
      reconnect: false
    });
    this.#clients.push(client);
    const roster = AccountsRoster.join(client, options);
    await roster.ready;

    return roster;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    for (const client of this.#clients) {
      client.destroy();
    }
    await this.#server.close();
  }
}
