// Import Internal Dependencies
import type {
  DesktopCalls,
  RemoteServer,
  RemoteServerDraft
} from "../../ipc/pages.ts";
import type { Desk } from "../AppPages.ts";
import { remotePartition } from "../sessions/partitions.ts";
import type { StudioWindows } from "../windows/StudioWindows.ts";
import type { RemoteServers } from "./RemoteServers.ts";

export type ForgetSession = (origin: string) => Promise<void>;

export interface RemotesDeskOptions {
  servers: RemoteServers;
  windows: Pick<StudioWindows, "open">;
  forgetSession: ForgetSession;
}

export class RemotesDesk implements Desk<DesktopCalls["remotes"]> {
  #servers: RemoteServers;
  #windows: Pick<StudioWindows, "open">;
  #forgetSession: ForgetSession;

  constructor(
    options: RemotesDeskOptions
  ) {
    this.#servers = options.servers;
    this.#windows = options.windows;
    this.#forgetSession = options.forgetSession;
  }

  list(): Promise<RemoteServer[]> {
    return this.#servers.list();
  }

  add(
    draft: RemoteServerDraft
  ): Promise<RemoteServer> {
    return this.#servers.add(draft);
  }

  update(
    id: string,
    draft: RemoteServerDraft
  ): Promise<RemoteServer> {
    return this.#servers.update(id, draft);
  }

  async remove(
    id: string
  ): Promise<void> {
    const orphaned = await this.#servers.remove(id);
    if (orphaned !== null) {
      await this.#forgetSession(orphaned);
    }
  }

  async open(
    id: string
  ): Promise<void> {
    const address = await this.#servers.address(id);
    await this.#windows.open(
      address.toURL(),
      remotePartition(address.origin)
    );
  }
}
