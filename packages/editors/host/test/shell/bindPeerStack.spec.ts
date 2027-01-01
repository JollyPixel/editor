// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PeerListSource,
  PresencePeer
} from "@jolly-pixel/ui";
import {
  PeerFollow,
  PeopleFilter
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { bindPeerStack } from "#src/shell/bindPeerStack.ts";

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
    ...peers: PresencePeer[]
  ): void {
    this.peers = [kSelf, ...peers];
    for (const listener of this.#listeners) {
      listener(this.peers);
    }
  }
}

function boundStack(
  context: TestContext,
  follow = new PeerFollow()
) {
  const stack = document.createElement("jolly-presence-stack");
  document.body.append(stack);
  const peers = new FakePeerList();
  const selected: string[] = [];
  const people = new PeopleFilter();
  const unbind = bindPeerStack(
    stack,
    peers,
    (clientId) => selected.push(clientId),
    { follow, people }
  );
  context.after(() => {
    unbind();
    stack.remove();
  });

  return {
    stack,
    people,
    follow,
    peers,
    selected,
    unbind,
    dispatch: (type: string, detail: object) => stack.dispatchEvent(new CustomEvent(type, { detail }))
  };
}

describe("bindPeerStack", () => {
  test("selects the connection of a clicked avatar until unbound", (t) => {
    const { selected, unbind, dispatch } = boundStack(t);

    dispatch("jolly-peer-select", { clientId: "client-7" });
    unbind();
    dispatch("jolly-peer-select", { clientId: "client-9" });

    assert.deepEqual(selected, ["client-7"]);
  });

  test("lists the people shown only, and still joins a hidden one", (t) => {
    const { stack, people, follow, peers, selected } = boundStack(t);
    peers.change(kAda, { ...kGuest, visitor: true });
    function listed() {
      return stack.peers.map(({ clientId }) => clientId);
    }
    assert.deepEqual(listed(), ["self", "client-7", "guest-3"]);

    people.shown = "members";
    assert.deepEqual(listed(), ["self", "client-7"]);
    people.shown = "nobody";
    assert.deepEqual(listed(), ["self"]);

    follow.join("ada");
    assert.deepEqual(selected, ["client-7"]);
  });

  test("selects a joined person at once when listed, or as soon as they are", (t) => {
    const asked = new PeerFollow();
    asked.join("ada");
    const { follow, peers, selected, unbind } = boundStack(t, asked);

    assert.deepEqual(selected, []);
    peers.change(kAda);
    peers.change(kAda);
    follow.join("ada");
    unbind();
    follow.join("ada");
    peers.change(kAda);

    assert.deepEqual(selected, ["client-7", "client-7"]);
  });

  test("selects a joined guest by connection, never the local peer", (t) => {
    const { follow, peers, selected } = boundStack(t);
    peers.change(kAda, kGuest);

    follow.join("me");
    follow.join("guest-3");

    assert.deepEqual(selected, ["guest-3"]);
  });

  test("offers In-eye on another person's avatar once the page can start it", (t) => {
    const { follow, peers, unbind, dispatch } = boundStack(t);
    peers.change(kAda);
    const started: string[] = [];
    function requestMenu(
      clientId: string
    ) {
      dispatch("jolly-peer-context-request", { clientId, x: 4, y: 8 });

      return document.querySelector("jolly-context-menu");
    }

    assert.equal(requestMenu("client-7"), null);
    follow.connect({
      reportMirrored: () => undefined,
      startInEye: (personId) => started.push(personId)
    });
    assert.equal(requestMenu("self"), null);
    const menu = requestMenu("client-7");
    assert.deepEqual(menu?.items.map((item) => item !== "separator" && item.label), ["In-eye"]);
    menu.dispatchEvent(new CustomEvent("jolly-context-action", { detail: { id: "in-eye" } }));
    assert.deepEqual(started, ["ada"]);

    unbind();
    assert.equal(document.querySelector("jolly-context-menu"), null);
  });
});
