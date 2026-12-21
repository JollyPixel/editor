// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PeerListSource,
  PresencePeer,
  PresenceStack
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { bindPeerStack } from "#src/shell/bindPeerStack.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";

// CONSTANTS
const kSelf: PresencePeer = {
  clientId: "self",
  displayName: "Me",
  color: "red",
  peerId: "me",
  self: true
};
const kAda: PresencePeer = {
  clientId: "client-7",
  displayName: "Ada",
  color: "blue",
  peerId: "ada"
};
const kGuest: PresencePeer = {
  clientId: "guest-3",
  displayName: "Guest",
  color: "green"
};

class FakePeerList implements PeerListSource {
  peers: readonly PresencePeer[] = [kSelf];
  #listeners = new Set<(peers: readonly PresencePeer[]) => void>();

  subscribe(
    _event: "peersChange",
    listener: (peers: readonly PresencePeer[]) => void
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  change(
    peers: readonly PresencePeer[]
  ): void {
    this.peers = peers;
    for (const listener of this.#listeners) {
      listener(peers);
    }
  }
}

function createStack(): PresenceStack {
  return new EventTarget() as unknown as PresenceStack;
}

describe("bindPeerStack", () => {
  test("selects the connection of a clicked avatar", () => {
    const stack = createStack();
    const selected: string[] = [];
    const unbind = bindPeerStack(stack, new FakePeerList(), (clientId) => selected.push(clientId), {
      follow: new PeerFollow()
    });

    stack.dispatchEvent(new CustomEvent("jolly-peer-select", {
      detail: { clientId: "client-7" }
    }));
    unbind();
    stack.dispatchEvent(new CustomEvent("jolly-peer-select", {
      detail: { clientId: "client-9" }
    }));

    assert.deepEqual(selected, ["client-7"]);
  });

  test("selects a joined person at once when listed, or as soon as they are", () => {
    const follow = new PeerFollow();
    const peers = new FakePeerList();
    const selected: string[] = [];

    follow.join("ada");
    const unbind = bindPeerStack(createStack(), peers, (clientId) => selected.push(clientId), {
      follow
    });
    const early = [...selected];
    peers.change([kSelf, kAda]);
    peers.change([kSelf, kAda]);
    follow.join("ada");
    unbind();
    follow.join("ada");
    peers.change([kSelf, kAda]);

    assert.deepEqual(early, []);
    assert.deepEqual(selected, ["client-7", "client-7"]);
  });

  test("selects a joined guest by connection, never the local peer", () => {
    const follow = new PeerFollow();
    const peers = new FakePeerList();
    const selected: string[] = [];
    const unbind = bindPeerStack(createStack(), peers, (clientId) => selected.push(clientId), {
      follow
    });
    peers.change([kSelf, kAda, kGuest]);

    follow.join("me");
    follow.join("guest-3");
    unbind();

    assert.deepEqual(selected, ["guest-3"]);
  });

  test("offers In-eye on a person's avatar when the page can start it", async() => {
    const follow = new PeerFollow();
    const peers = new FakePeerList();
    peers.change([kSelf, kAda]);
    const stack = document.createElement("jolly-presence-stack");
    document.body.append(stack);
    const started: string[] = [];

    function request(
      clientId: string
    ): void {
      stack.dispatchEvent(new CustomEvent("jolly-peer-context-request", {
        detail: { clientId, x: 4, y: 8 }
      }));
    }

    const unbind = bindPeerStack(stack, peers, () => undefined, { follow });
    request("client-7");
    const unoffered = document.querySelector("jolly-context-menu");
    follow.connect({
      reportMirrored: () => undefined,
      startInEye: (personId) => started.push(personId)
    });
    request("self");
    const forSelf = document.querySelector("jolly-context-menu");
    request("client-7");
    const menu = document.querySelector("jolly-context-menu");
    const labels = menu?.items.map((item) => (item === "separator" ? item : item.label));
    menu?.dispatchEvent(new CustomEvent("jolly-context-action", {
      detail: { id: "in-eye" }
    }));
    unbind();
    stack.remove();

    assert.equal(unoffered, null);
    assert.equal(forSelf, null);
    assert.deepEqual(labels, ["In-eye"]);
    assert.deepEqual(started, ["ada"]);
    assert.equal(document.querySelector("jolly-context-menu"), null);
  });
});
