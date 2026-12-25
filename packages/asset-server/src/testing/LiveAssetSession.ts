// Import Node.js Dependencies
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type { AssetKindHandler } from "../model/kinds/AssetKindHandler.ts";
import type { AssetCommandHeader } from "../model/kinds/AssetLiveProtocol.ts";
import {
  LiveAssetRoom,
  type LiveAssetRoomOptions,
  type SentCommandHeader
} from "./LiveAssetRoom.ts";
import {
  mockAssetRoom,
  type AssetServerMessage,
  type MockAssetRoom
} from "./MockAssetRoom.ts";

export interface SessionDocument {
  readonly document: unknown;
  readonly ready: Promise<void>;

  dispose(): void;
}

export interface SessionDocumentKind<
  TCommand,
  TSynced extends SessionDocument
> {
  syncDocument(
    room: MockAssetRoom<TCommand, any>
  ): TSynced;
}

export interface SessionPeer<
  TCommand,
  TSynced extends SessionDocument
> {
  readonly clientId: string;
  readonly room: MockAssetRoom<TCommand, unknown>;
  readonly synced: TSynced;
  readonly document: TSynced["document"];
}

export interface LiveAssetSessionOptions<
  TState,
  TSynced extends SessionDocument
> extends LiveAssetRoomOptions {
  /**
   * Asserts that a peer holds the room's state. `settle()` calls it for every
   * peer.
   */
  readonly converged?: (
    document: TSynced["document"],
    state: TState,
    clientId: string
  ) => void;
}

export class LiveAssetSession<
  TState,
  TCommand extends AssetCommandHeader,
  TRelay extends object,
  TSynced extends SessionDocument
> {
  readonly server: LiveAssetRoom<TState, TCommand, TRelay>;
  readonly peers: SessionPeer<TCommand, TSynced>[] = [];

  #documentKind: SessionDocumentKind<TCommand, TSynced>;
  #converged: LiveAssetSessionOptions<TState, TSynced>["converged"];

  constructor(
    handler: AssetKindHandler<TState, TCommand, TRelay>,
    documentKind: SessionDocumentKind<TCommand, TSynced>,
    options: LiveAssetSessionOptions<TState, TSynced> = {}
  ) {
    this.server = new LiveAssetRoom(handler, options);
    this.#documentKind = documentKind;
    this.#converged = options.converged;
  }

  get state(): TState {
    return this.server.state;
  }

  async join(
    clientId: string
  ): Promise<SessionPeer<TCommand, TSynced>> {
    const room = mockAssetRoom<TCommand, unknown>(clientId);
    const synced = this.#documentKind.syncDocument(room);
    const peer: SessionPeer<TCommand, TSynced> = {
      clientId,
      room,
      synced,
      document: synced.document
    };
    this.peers.push(peer);
    await this.server.connect(clientId);
    this.deliver(peer);
    await synced.ready;

    return peer;
  }

  send(
    clientId: string,
    command: object,
    header?: SentCommandHeader
  ): Promise<void> {
    return this.server.send(clientId, command, header);
  }

  async upload(
    peer: SessionPeer<TCommand, TSynced>
  ): Promise<number> {
    const { clientId, room } = peer;
    const sent = room.sent.splice(0);
    for (const message of sent) {
      await this.server.receive(clientId, message);
    }
    const { resyncs } = room;
    room.resyncs = 0;
    if (resyncs > 0) {
      await this.server.resync(clientId);
    }

    return sent.length + resyncs;
  }

  deliver(
    peer: SessionPeer<TCommand, TSynced>
  ): AssetServerMessage<TCommand, unknown>[] {
    const messages = this.server.take(peer.clientId);
    for (const message of messages) {
      peer.room.receive(message);
    }

    return messages;
  }

  async settle(): Promise<void> {
    let moved = true;
    while (moved) {
      moved = false;
      for (const peer of this.peers) {
        moved = await this.upload(peer) > 0 || moved;
      }
      for (const peer of this.peers) {
        moved = this.deliver(peer).length > 0 || moved;
      }
      await setImmediate();
    }

    for (const { clientId, document } of this.peers) {
      this.#converged?.(document, this.state, clientId);
    }
  }

  dispose(): void {
    for (const { synced } of this.peers.splice(0)) {
      synced.dispose();
    }
  }
}
