// Import Third-party Dependencies
import type { ReactiveControllerHost } from "lit";

// Import Internal Dependencies
import type { LocalServerStatus } from "../ipc/pages.ts";
import { desktop } from "./desktop.ts";
import { whileConnected } from "./whileConnected.ts";

// CONSTANTS
const kLabels: Record<LocalServerStatus["state"], string> = {
  stopped: "Stopped",
  starting: "Starting",
  running: "Running",
  stopping: "Stopping",
  failed: "Failed"
};

export type StatusListener = (status: LocalServerStatus) => void;

export class LocalServerController {
  status: LocalServerStatus = {
    state: "stopped"
  };

  #host: ReactiveControllerHost;
  #changed: StatusListener;

  constructor(
    host: ReactiveControllerHost,
    changed: StatusListener = () => undefined
  ) {
    this.#host = host;
    this.#changed = changed;
    whileConnected(host, () => {
      void desktop.localServer.status().then((status) => this.#show(status));

      return desktop.localServer.on("status", (status) => this.#show(status));
    });
  }

  get label(): string {
    return kLabels[this.status.state];
  }

  get running(): boolean {
    return this.status.state === "running";
  }

  get owned(): boolean {
    return this.status.state === "running" && this.status.owner;
  }

  get awaitingOwner(): boolean {
    return this.status.state === "running" && !this.status.owner;
  }

  get busy(): boolean {
    return this.status.state === "starting" ||
      this.status.state === "stopping";
  }

  toggle(): Promise<void> {
    return this.running ?
      desktop.localServer.stop() :
      desktop.localServer.start();
  }

  #show(
    status: LocalServerStatus
  ): void {
    this.status = status;
    this.#host.requestUpdate();
    this.#changed(status);
  }
}
