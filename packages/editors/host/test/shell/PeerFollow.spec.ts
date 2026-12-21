// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PeerFollow } from "#src/shell/PeerFollow.ts";

describe("PeerFollow", () => {
  test("tells its watchers who is followed, at once and on each change", () => {
    const follow = new PeerFollow();
    const seen: Array<string | null> = [];
    const watching = new AbortController();

    follow.personId = "ada";
    follow.watch((personId) => seen.push(personId), watching.signal);
    follow.personId = "ada";
    follow.personId = null;
    watching.abort();
    follow.personId = "bob";

    assert.deepEqual(seen, ["ada", null]);
    assert.equal(follow.personId, "bob");
  });

  test("keeps a join asked before anyone listens for the first listener", () => {
    const follow = new PeerFollow();
    const first: string[] = [];
    const second: string[] = [];
    const listening = new AbortController();

    follow.join("ada");
    follow.join("bob");
    follow.onJoin((personId) => first.push(personId), listening.signal);
    follow.onJoin((personId) => second.push(personId), listening.signal);
    follow.join("carol");
    listening.abort();
    follow.join("dave");

    assert.deepEqual(first, ["bob", "carol"]);
    assert.deepEqual(second, ["carol"]);
  });

  test("reports to its shell whether the editor mirrors a view, from before it connected", () => {
    const follow = new PeerFollow();
    const reported: boolean[] = [];

    const releaseFirst = follow.mirror();
    follow.connect({
      reportMirrored: (mirrored) => reported.push(mirrored),
      startInEye: () => undefined
    });
    const releaseSecond = follow.mirror();
    releaseFirst();
    releaseFirst();
    const stillMirrors = follow.mirrors;
    releaseSecond();

    assert.deepEqual([stillMirrors, reported], [true, [true, false]]);
  });

  test("offers in-eye once connected to a shell, and passes the request on", () => {
    const follow = new PeerFollow();
    const started: string[] = [];

    const before = follow.offersInEye;
    follow.startInEye("ada");
    follow.connect({
      reportMirrored: () => undefined,
      startInEye: (personId) => started.push(personId)
    });
    follow.startInEye("bob");

    assert.deepEqual([before, follow.offersInEye], [false, true]);
    assert.deepEqual(started, ["bob"]);
  });
});
