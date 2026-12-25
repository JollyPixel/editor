// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import type { ClientEventMap } from "@jolly-pixel/network/client";
import { peerIdentity } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  parseFrameMessage,
  parseProfileCaptureReply,
  parseSnapshotReply
} from "#src/shell/protocol.ts";
import type { ShellChannel } from "#src/shell/ShellChannel.ts";
import {
  fakeShell,
  type FakeParent
} from "../helpers/shell.ts";

// CONSTANTS
const kImage = new Uint8Array([1, 2, 3]);
const kRequests = [
  {
    type: "jolly-profile-capture",
    field: "frames",
    action: "profile",
    parse: parseProfileCaptureReply,
    result: { calls: 3 },
    handle: (shell: ShellChannel, accept: (request: object) => void, signal: AbortSignal) => {
      shell.onProfileCapture(async(request) => {
        accept(request);

        return { calls: 3 };
      }, signal);
    }
  },
  {
    type: "jolly-snapshot",
    field: "size",
    action: "take a snapshot",
    parse: parseSnapshotReply,
    result: kImage,
    handle: (shell: ShellChannel, accept: (request: object) => void, signal: AbortSignal) => {
      shell.onSnapshot(async(request) => {
        accept(request);

        return kImage.slice();
      }, signal);
    }
  }
];

async function ask(
  push: FakeParent["push"],
  data: object
): Promise<unknown> {
  const { port1, port2 } = new MessageChannel();
  const answered = Promise.withResolvers<unknown>();
  port1.addEventListener("message", (event) => answered.resolve(event.data), { once: true });
  port1.start();
  push({ ...data, timeoutMs: 1_000 }, { ports: [port2] });
  const reply = await answered.promise;
  port1.close();

  return reply;
}

describe("ShellChannel", () => {
  for (const { type, field, action, parse, result, handle } of kRequests) {
    test(`answers each request to ${action} on its port while an editor handles it`, async() => {
      const { shell, push } = fakeShell();
      const asked: object[] = [];
      const listening = new AbortController();
      function accept(
        accepted: object
      ): void {
        asked.push(accepted);
        if (asked.length > 1) {
          throw new Error("Too many");
        }
      }
      async function request(
        amount: number
      ): Promise<unknown> {
        return parse(await ask(push, { type, [field]: amount }));
      }

      const early = await request(1);
      handle(shell, accept, AbortSignal.abort());
      assert.deepEqual(await request(1), early);
      const replaced = new AbortController();
      handle(shell, accept, replaced.signal);
      handle(shell, accept, listening.signal);
      replaced.abort();
      const replies = [await request(30), await request(300)];
      listening.abort();

      assert.deepEqual(early, { error: `This editor is not ready to ${action} yet.`, result: null });
      assert.deepEqual(replies, [{ error: null, result }, { error: "Too many", result: null }]);
      assert.deepEqual(await request(30), early);
      assert.deepEqual(asked, [30, 300].map((amount) => {
        return { [field]: amount, timeoutMs: 1_000 };
      }));
    });
  }

  test("posts each command to the shell origin as a frame message it accepts", () => {
    const { shell, posted, origins } = fakeShell();

    shell.openAsset("map-1");
    shell.openAsset("map-1", "object:spawn");
    shell.toggleConsole();
    shell.toggleWindow();
    shell.play("scene");
    shell.reportMirrored(true);
    shell.startInEye("ada");
    shell.updatePreferences("runtime", { stats: false });
    const upload = shell.notify({ tone: "loading", title: "Replacing", progress: 0 });
    upload.update({ tone: "success", title: "Replaced", progress: null });
    upload.dismiss();
    const { id } = upload;

    assert.deepEqual(posted, [
      { type: "jolly-open-asset", target: "map-1" },
      { type: "jolly-open-asset", target: "map-1", reveal: "object:spawn" },
      { type: "jolly-toggle-console" },
      { type: "jolly-toggle-window" },
      { type: "jolly-play", scope: "scene" },
      { type: "jolly-view-mirrored", mirrored: true },
      { type: "jolly-in-eye", personId: "ada" },
      { type: "jolly-update-preferences", scope: "runtime", patch: { stats: false } },
      {
        type: "jolly-notification",
        id,
        notification: { tone: "loading", title: "Replacing", progress: 0 }
      },
      {
        type: "jolly-notification-update",
        id,
        patch: { tone: "success", title: "Replaced", progress: null }
      },
      { type: "jolly-notification-dismiss", id }
    ]);
    assert.deepEqual(posted.map(parseFrameMessage), posted);
    assert.deepEqual([...new Set(origins)], [shell.origin]);
    assert.notEqual(shell.notify({ tone: "info", title: "Next" }).id, id);
  });

  test("reads the launch identity with its avatar and a color derived from its peer id", () => {
    const identity = { username: "alice", peerId: "p-1" };
    const avatar = "/api/accounts/p-1/avatar?v=1";

    assert.deepEqual(fakeShell({ identity }).shell.identity, peerIdentity("alice", "p-1"));
    assert.equal(fakeShell({ identity: { ...identity, avatar } }).shell.identity?.avatar, avatar);
    assert.equal(fakeShell().shell.identity, null);
  });

  test("reports a refused client and reconnects it once the shell renews the session", () => {
    const { shell, posted, push } = fakeShell();
    const renewed = { type: "jolly-session-renewed" };
    let reconnects = 0;
    const client = Object.assign(new Emitter<ClientEventMap>(), {
      reconnect: () => {
        reconnects++;
      }
    });
    shell.renewWhenRefused(client);

    push(renewed);
    client.emit("unauthorized", "unauthorized");
    push(renewed, { source: window });
    push(renewed, { origin: "http://elsewhere.test" });
    assert.equal(reconnects, 0);
    push(renewed);
    push(renewed);

    assert.equal(reconnects, 1);
    assert.deepEqual(posted, [{ type: "jolly-session-refused" }]);
  });
});
