// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetRoom,
  mockAssetRoom,
  type LiveAssetRoomOptions,
  type MockAssetRoom
} from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import {
  scriptAssetKind,
  type ScriptAssetKindOptions
} from "#src/asset/scriptAssetKind.ts";
import type { ScriptDocument } from "#src/model/ScriptDocument.ts";
import type { ScriptText } from "#src/model/ScriptText.ts";
import type { ScriptRelayRequest } from "#src/network/ScriptCommand.schema.ts";
import { SyncedScript } from "#src/network/textDocumentKind.ts";
import type {
  ScriptNetworkCommand,
  ScriptSnapshot
} from "#src/network/types.ts";

export interface ScriptPeer {
  readonly clientId: string;
  readonly room: MockAssetRoom<ScriptNetworkCommand, ScriptSnapshot>;
  readonly script: SyncedScript;
  readonly document: ScriptDocument;
}

export class ScriptSession {
  readonly server: LiveAssetRoom<ScriptText, ScriptNetworkCommand, ScriptRelayRequest>;
  readonly peers: ScriptPeer[] = [];

  constructor(
    text: string,
    options: ScriptAssetKindOptions & LiveAssetRoomOptions = {}
  ) {
    this.server = new LiveAssetRoom(scriptAssetKind(options), options);
    this.server.state.replace(text);
  }

  async join(
    clientId: string
  ): Promise<ScriptPeer> {
    const room = mockAssetRoom<ScriptNetworkCommand, ScriptSnapshot>(clientId);
    const script = new SyncedScript(room);
    const peer: ScriptPeer = {
      clientId,
      room,
      script,
      document: script.document
    };
    this.peers.push(peer);
    await this.server.connect(clientId);
    this.deliver(peer);

    return peer;
  }

  deliver(
    peer: ScriptPeer
  ): number {
    const messages = this.server.take<ScriptSnapshot>(peer.clientId);
    messages.forEach((message) => peer.room.receive(message));

    return messages.length;
  }

  async resnapshot(
    peer: ScriptPeer
  ): Promise<void> {
    this.server.take(peer.clientId);
    await this.server.resync(peer.clientId);
    this.deliver(peer);
  }

  async upload(
    peer: ScriptPeer
  ): Promise<number> {
    const sent = peer.room.sent.splice(0);
    for (const message of sent) {
      await this.server.receive(peer.clientId, message);
    }

    return sent.length;
  }

  async settle(
    expected?: string
  ): Promise<void> {
    let moved = true;
    while (moved) {
      moved = false;
      for (const peer of this.peers) {
        if (await this.upload(peer) > 0 || this.deliver(peer) > 0) {
          moved = true;
        }
      }
    }

    const { text } = this.server.state;
    assert.equal(text, expected ?? text);
    for (const { clientId, document } of this.peers) {
      assert.equal(document.text, text, clientId);
    }
  }
}
