// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PeerFollow } from "../../../src/network/follow/PeerFollow.ts";

describe("PeerFollow", () => {
  test("tells its watchers who is followed, at once and on each change", () => {
    const follow = new PeerFollow();
    const seen: Array<string | null> = [];
    const watching = new AbortController();

    follow.personId = "ada";
    follow.watch((personId) => seen.push(personId), watching.signal);
    follow.watch((personId) => seen.push(personId), AbortSignal.abort());
    follow.personId = "ada";
    follow.personId = null;
    watching.abort();
    follow.personId = "bob";

    assert.deepEqual(seen, ["ada", null]);
    assert.equal(follow.personId, "bob");
  });

  test("keeps the last join asked before anyone listens for the first listener", () => {
    const follow = new PeerFollow();
    const first: string[] = [];
    const second: string[] = [];
    const listening = new AbortController();

    follow.join("ada");
    follow.join("bob");
    follow.onJoin((personId) => first.push(personId), AbortSignal.abort());
    follow.onJoin((personId) => first.push(personId), listening.signal);
    follow.onJoin((personId) => second.push(personId), listening.signal);
    follow.join("carol");
    listening.abort();
    follow.join("dave");

    assert.deepEqual(first, ["bob", "carol"]);
    assert.deepEqual(second, ["carol"]);
  });

  test("offers its shell in-eye and mirroring once connected, reporting views mirrored before", () => {
    const follow = new PeerFollow();
    const reported: boolean[] = [];
    const started: string[] = [];

    const releaseFirst = follow.mirror();
    follow.startInEye("ada");
    assert.equal(follow.offersInEye, false);
    follow.connect({
      reportMirrored: (mirrored) => reported.push(mirrored),
      startInEye: (personId) => started.push(personId)
    });
    assert.equal(follow.offersInEye, true);
    follow.startInEye("bob");
    const releaseSecond = follow.mirror();
    releaseFirst();
    releaseFirst();
    assert.equal(follow.mirrors, true);
    releaseSecond();

    assert.deepEqual(reported, [true, false]);
    assert.deepEqual(started, ["bob"]);
  });
});
