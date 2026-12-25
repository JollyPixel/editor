// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { PeerLink } from "#src/offline/peer/PeerLink.ts";
import type {
  PeerSignal,
  PeerSignalListener
} from "#src/offline/peer/signaling/PeerSignaling.ts";
import { FakePeerConnection } from "../../helpers/offline/fakePeerConnection.ts";
import { stubProperty } from "../../helpers/stub.ts";

test("PeerLink sends its offer and real candidates, and hears only its own peer and session", async(t) => {
  t.after(stubProperty(globalThis, "RTCPeerConnection", FakePeerConnection));
  const sent: PeerSignal["type"][] = [];
  const listeners = new Set<PeerSignalListener>();
  const linking = PeerLink.offer({
    signaling: {
      id: "guest",
      send: ({ signal }) => sent.push(signal.type),
      subscribe: (listener) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      },
      close: () => undefined
    },
    remote: "host",
    session: "session"
  });
  linking.catch(() => undefined);
  async function refuse(
    from: string,
    session: string
  ): Promise<void> {
    for (const listener of listeners) {
      listener({
        from,
        to: "guest",
        session,
        signal: {
          type: "answer",
          sdp: "malformed"
        }
      });
    }
    await setImmediate();
  }
  await setImmediate();
  await setImmediate();
  assert.deepEqual(sent, ["offer", "candidate"]);

  await refuse("stranger", "session");
  await refuse("host", "another session");
  assert.equal(listeners.size, 1);

  await refuse("host", "session");
  await assert.rejects(linking, /closed before it opened/);
  assert.equal(listeners.size, 0);
});
