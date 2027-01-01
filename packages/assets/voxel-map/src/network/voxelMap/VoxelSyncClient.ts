// Import Third-party Dependencies
import { CommandSync } from "@jolly-pixel/network/client";
import type { AssetRoomNotice } from "@jolly-pixel/asset-server";
import {
  isVoxelWorldCommand,
  type VoxelCommandListener,
  type VoxelDocument,
  type VoxelWorldJSON
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VoxelEdits } from "../../history/VoxelEdits.ts";
import type {
  VoxelMapNetworkCommand,
  VoxelMapRoom
} from "./types.ts";
import { VoxelReconciler } from "./VoxelReconciler.ts";

export interface VoxelSyncClientOptions {
  room: VoxelMapRoom;
  document: VoxelDocument;
}

export class VoxelSyncClient extends CommandSync<
  VoxelMapNetworkCommand,
  VoxelWorldJSON,
  AssetRoomNotice
> {
  readonly edits: VoxelEdits;

  #document: VoxelDocument;
  #reconciler: VoxelReconciler;
  #onCommand: VoxelCommandListener;
  #onLoaded: () => void;

  constructor(
    options: VoxelSyncClientOptions
  ) {
    const reconciler = new VoxelReconciler(options.document);
    const edits = new VoxelEdits(options.document);
    super(options.room, {
      reconciler,
      receipts: edits.receipts
    });
    const { document } = options;

    this.edits = edits;
    this.#document = document;
    this.#reconciler = reconciler;
    this.#onCommand = (command, { origin }) => {
      if (origin === "local" && isVoxelWorldCommand(command)) {
        const change = edits.trackedChange(command);
        if (change === undefined) {
          throw new Error("VoxelSyncClient: a local command has no tracked change.");
        }
        reconciler.capture(this.sendChange(command, change));
      }
      reconciler.observe(command);
    };
    this.#onLoaded = () => reconciler.observe();
    document.on("command", this.#onCommand);
    document.on("loaded", this.#onLoaded);
    this.on("snapshot", (snapshot) => document.load(snapshot));
    this.on("command", (command) => this.#applyRemote(command));
  }

  replaceWorld(
    data: VoxelWorldJSON
  ): void {
    this.#reconciler.capture(this.send({
      action: "world-replace",
      data
    }));
  }

  override destroy(): void {
    this.#document.off("command", this.#onCommand);
    this.#document.off("loaded", this.#onLoaded);
    this.#reconciler.dispose();
    this.edits.dispose();
    super.destroy();
  }

  #applyRemote(
    command: VoxelMapNetworkCommand
  ): void {
    if (command.action === "world-replace") {
      return;
    }

    this.#document.applyCommand(command, {
      origin: "remote",
      clientId: command.clientId
    });
  }
}
