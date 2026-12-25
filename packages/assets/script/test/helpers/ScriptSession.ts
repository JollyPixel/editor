// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetSession,
  type LiveAssetRoomOptions,
  type SessionPeer
} from "@jolly-pixel/asset-server/testing";

// Import Internal Dependencies
import {
  scriptAssetKind,
  type ScriptAssetKindOptions
} from "#src/asset/scriptAssetKind.ts";
import type { ScriptText } from "#src/model/ScriptText.ts";
import type { ScriptRelayRequest } from "#src/network/ScriptCommand.schema.ts";
import {
  textDocumentKind,
  type SyncedScript
} from "#src/network/textDocumentKind.ts";
import type { ScriptNetworkCommand } from "#src/network/types.ts";

export type ScriptPeer = SessionPeer<ScriptNetworkCommand, SyncedScript>;

export class ScriptSession extends LiveAssetSession<
  ScriptText,
  ScriptNetworkCommand,
  ScriptRelayRequest,
  SyncedScript
> {
  constructor(
    text: string,
    options: ScriptAssetKindOptions & LiveAssetRoomOptions = {}
  ) {
    super(scriptAssetKind(options), textDocumentKind("script"), {
      ...options,
      converged: (document, state, clientId) => assert.equal(document.text, state.text, clientId)
    });
    this.state.replace(text);
  }

  async resnapshot(
    peer: ScriptPeer
  ): Promise<void> {
    this.server.take(peer.clientId);
    await this.server.resync(peer.clientId);
    this.deliver(peer);
  }

  async settleOn(
    text: string
  ): Promise<void> {
    await this.settle();
    assert.equal(this.state.text, text);
  }
}
