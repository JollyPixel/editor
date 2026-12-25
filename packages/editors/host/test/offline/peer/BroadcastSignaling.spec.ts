// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BroadcastSignaling } from "#src/offline/peer/signaling/BroadcastSignaling.ts";
import type { PeerSignalMessage } from "#src/offline/peer/signaling/PeerSignaling.ts";

test("BroadcastSignaling delivers a signal to its addressee only, stamped with the sender", async(t) => {
  const [guest, host, bystander] = [0, 1, 2].map(() => new BroadcastSignaling());
  t.after(() => {
    for (const signaling of [guest, host, bystander]) {
      signaling.close();
    }
  });
  const received = [host, bystander].map((signaling) => new Promise<PeerSignalMessage>(
    (resolve) => {
      signaling.subscribe(resolve);
    }
  ));
  const offer = {
    to: host.id,
    session: "s1",
    signal: {
      type: "offer",
      sdp: "v=0"
    }
  } as const;
  const answer = {
    to: bystander.id,
    session: "s2",
    signal: {
      type: "answer",
      sdp: "v=0"
    }
  } as const;

  guest.send(offer);
  guest.send(answer);

  assert.deepEqual(await Promise.all(received), [
    { ...offer, from: guest.id },
    { ...answer, from: guest.id }
  ]);
});
