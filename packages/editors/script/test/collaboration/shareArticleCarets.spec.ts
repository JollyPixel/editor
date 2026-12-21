// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { ScriptDocument } from "@jolly-pixel/asset.script/client";
import { FakeNetwork } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { PeerReveal } from "#src/collaboration/PeerReveal.ts";
import { ScriptCollaboration } from "#src/collaboration/ScriptCollaboration.ts";
import { shareArticleCarets } from "#src/collaboration/shareArticleCarets.ts";
import type { ArticleMark } from "#src/panes/markdown/ArticleMarks.ts";
import { MarkdownSelectEvent } from "#src/panes/markdown/editing/MarkdownSelectEvent.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { FakePendingChanges } from "../helpers/pendingChanges.ts";

class FakeArticle extends EventTarget {
  marks: readonly ArticleMark[] = [];
  revealed: number[] = [];

  revealSource(
    offset: number
  ): void {
    this.revealed.push(offset);
  }
}

function setup() {
  const network = new FakeNetwork();
  const document = new ScriptDocument();
  document.load("# Title\n\nText.\n");
  const [local, bob] = ["A", "B"].map((clientId) => new ScriptCollaboration({
    room: network.connect(clientId),
    document,
    pendingChanges: new FakePendingChanges()
  }));
  const view = new FakeArticle();
  const shownInCode: string[] = [];
  const peerReveal = new PeerReveal((clientId) => {
    shownInCode.push(clientId);
  });

  return {
    local,
    bob,
    view,
    shownInCode,
    peerReveal,
    release: shareArticleCarets({
      view,
      collaboration: local,
      peerReveal
    })
  };
}

describe("shareArticleCarets", () => {
  test("shows each peer caret as a mark named and colored after the peer", () => {
    const { local, bob, view } = setup();

    bob.publish(new ScriptCaret(9, 13));

    const [{ peer }] = local.carets;
    assert.deepEqual(view.marks, [{
      label: peer.displayName,
      color: peer.color,
      anchor: 9,
      head: 13
    }]);
  });

  test("publishes the selection of the article as the local caret", () => {
    const { bob, view } = setup();

    view.dispatchEvent(new MarkdownSelectEvent(2, 7));

    assert.deepEqual(bob.carets.map(({ caret }) => caret.toJSON()), [{ anchor: 2, head: 7 }]);
  });

  test("reveals the caret of a peer in the article, and gives the reveal back once released", () => {
    const { local, bob, view, shownInCode, peerReveal, release } = setup();
    bob.publish(new ScriptCaret(9, 13));
    const [{ peer }] = local.carets;

    peerReveal.show(peer.clientId);
    assert.deepEqual(view.revealed, [13]);
    assert.deepEqual(shownInCode, []);

    release();
    peerReveal.show(peer.clientId);
    assert.deepEqual(view.revealed, [13]);
    assert.deepEqual(shownInCode, [peer.clientId]);
  });

  test("clears the marks and stops publishing once released", () => {
    const { bob, view, release } = setup();
    bob.publish(new ScriptCaret(3, 3));

    release();
    view.dispatchEvent(new MarkdownSelectEvent(2, 7));
    bob.publish(new ScriptCaret(4, 4));

    assert.deepEqual(view.marks, []);
    assert.equal(bob.carets.length, 0);
  });
});
