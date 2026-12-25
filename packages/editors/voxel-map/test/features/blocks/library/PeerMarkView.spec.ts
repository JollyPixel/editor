// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  PeerMarks,
  type PresencePeer
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { PeerMarkView } from "../../../../src/features/blocks/library/PeerMarkView.ts";
import { withSelf } from "../../../../src/features/blocks/library/withSelf.ts";

function peer(
  clientId: string
): PresencePeer {
  return {
    clientId,
    displayName: clientId.toUpperCase(),
    color: "#ff0000"
  };
}

function createMarks(
  ...clientIds: string[]
): PeerMarks<number> {
  return new PeerMarks(clientIds.map((clientId) => [peer(clientId), 3] as const));
}

function clientIds(
  peers: readonly PresencePeer[] = []
): string[] {
  return peers.map((entry) => entry.clientId);
}

describe("PeerMarkView", () => {
  it("highlights the first mark and dots up to three others", () => {
    assert.equal(PeerMarkView.create(createMarks(), 3), null);

    for (const [marks, dots, names] of [
      [["ada"], [], "ADA"],
      [["ada", "bob", "cleo"], ["bob", "cleo"], "ADA, BOB, CLEO"],
      [["ada", "bob", "cleo", "dan", "eve"], ["bob", "cleo", "dan"], "ADA, BOB, CLEO, DAN"]
    ]) {
      const view = PeerMarkView.create(createMarks(...marks), 3);

      assert.equal(view?.highlight.clientId, "ada");
      assert.deepEqual(clientIds(view?.dots), dots);
      assert.equal(view?.names, names);
    }
  });
});

describe("withSelf", () => {
  const local = {
    ...peer("ada"),
    self: true
  };
  const roster = [
    peer("bob"),
    {
      ...local,
      peerId: "account-ada",
      avatar: "/ada.webp"
    }
  ];

  it("puts the local peer of the roster before the peers on the selected block", () => {
    const [first, ...others] = withSelf(createMarks("bob", "cleo"), 3, roster).peersAt(3);

    assert.deepEqual(first, local);
    assert.deepEqual(clientIds(others), ["bob", "cleo"]);
  });

  it("falls back to an offline identity when the roster has no local peer", () => {
    const [first] = withSelf(createMarks(), 3, []).peersAt(3);

    assert.deepEqual([first.clientId, first.displayName, first.self], ["", "You", true]);
  });

  it("keeps peer marks when there is no local selection", () => {
    const marks = createMarks("bob");

    assert.equal(withSelf(marks, null, roster), marks);
  });
});
