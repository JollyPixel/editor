// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  parseLaunchMessage,
  type LaunchIdentity,
  type ShellCommand
} from "@jolly-pixel/editor.host";
import { RUNTIME_PREFERENCES } from "@jolly-pixel/editor.host/preferences";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  disposeFrames,
  editorFrames,
  frame,
  FRAME_ORIGIN,
  postFrom,
  recordPosts,
  scope
} from "../helpers/editorFrames.ts";
import { MAP_TAB } from "../helpers/editorTabs.ts";

afterEach(disposeFrames);

describe("EditorFrames", () => {
  test("answers its own frame's ready message with the launch and the page appearance", () => {
    scope();
    editorFrames().show(MAP_TAB);
    const posted = recordPosts(frame());

    postFrom(window, { type: "jolly-ready" });
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    assert.deepEqual(
      posted.map(([message, origin]) => {
        const launchMessage = parseLaunchMessage(message);
        assert.ok(launchMessage);
        const { ports, ...launch } = launchMessage;

        return [launch, Object.keys(ports), origin];
      }),
      [
        [
          {
            type: "jolly-launch",
            target: "map-1",
            appearance: { theme: "dark", density: "comfortable" },
            identity: null,
            socket: `${FRAME_ORIGIN}/ws-sync`,
            preferences: {},
            project: {
              layers: {
                render: [],
                collision: []
              },
              runtimeOptions: {}
            },
            visible: true
          },
          ["catalog"],
          FRAME_ORIGIN
        ]
      ]
    );
  });

  test("launches with the sync socket of the project the page belongs to", () => {
    const base = document.createElement("base");
    base.href = "/p/castle/";
    document.head.append(base);
    try {
      editorFrames().show(MAP_TAB);
      const posted = recordPosts(frame());

      postFrom(frame().contentWindow, { type: "jolly-ready" });

      assert.equal(
        parseLaunchMessage(posted[0]?.[0])?.socket,
        `${FRAME_ORIGIN}/p/castle/ws-sync`
      );
    }
    finally {
      base.remove();
    }
  });

  test("launches with the shell's preferences, then pushes each change", () => {
    const preferences = new Preferences({
      overrides: [["runtime", { stats: false }]]
    });
    editorFrames({ preferences }).show(MAP_TAB);
    const posted = recordPosts(frame());

    postFrom(frame().contentWindow, { type: "jolly-ready" });
    preferences.assign(RUNTIME_PREFERENCES, "profiler", true);

    assert.deepEqual(
      parseLaunchMessage(posted[0]?.[0])?.preferences,
      { runtime: { stats: false } }
    );
    assert.deepEqual(posted[1], [
      { type: "jolly-preferences", scope: "runtime", overrides: { stats: false, profiler: true } },
      FRAME_ORIGIN
    ]);
  });

  test("launches every frame as the shell's current peer", () => {
    const alice: LaunchIdentity = {
      username: "alice",
      peerId: "peer-alice"
    };
    let identity = alice;
    editorFrames({ identity: () => identity }).show(MAP_TAB);
    const posted = recordPosts(frame());

    postFrom(frame().contentWindow, { type: "jolly-ready" });
    identity = {
      ...alice,
      avatar: "/api/accounts/peer-alice/avatar?v=2"
    };
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    assert.deepEqual(
      posted.map(([message]) => parseLaunchMessage(message)?.identity),
      [
        alice,
        {
          ...alice,
          avatar: "/api/accounts/peer-alice/avatar?v=2"
        }
      ]
    );
  });

  test("sends a catalog port with each launch and stops the previous one", () => {
    const served: MessagePort[] = [];
    const stopped: MessagePort[] = [];
    const frames = editorFrames({
      share: {
        serve: (connector) => {
          served.push(connector);

          return () => stopped.push(connector);
        }
      }
    });
    frames.show(MAP_TAB);
    const transferred: unknown[] = [];
    const { contentWindow } = frame();
    assert.ok(contentWindow);
    Object.assign(contentWindow, {
      postMessage: (_message: unknown, _origin: string, transfer: unknown[]) => {
        transferred.push(...transfer);
      }
    });

    postFrom(frame().contentWindow, { type: "jolly-ready" });
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    assert.strictEqual(served.length, 2);
    assert.strictEqual(transferred.length, 2);
    assert.deepEqual(stopped, [served[0]]);

    frames.remove(MAP_TAB.id);
    assert.deepEqual(stopped, served);
  });

  test("connects a console port with each launch and focuses the shown frame", () => {
    const calls: string[] = [];
    const frames = editorFrames({
      consoles: {
        connect: (id) => {
          calls.push(`connect ${id}`);

          return () => calls.push(`disconnect ${id}`);
        },
        focus: (id) => calls.push(`focus ${id}`)
      }
    });
    frames.show(MAP_TAB);
    const launches: Array<[unknown, unknown[]]> = [];
    const { contentWindow } = frame();
    assert.ok(contentWindow);
    Object.assign(contentWindow, {
      postMessage: (message: unknown, _origin: string, transfer: unknown[]) => {
        if (parseLaunchMessage(message) !== undefined) {
          launches.push([message, transfer]);
        }
      }
    });

    postFrom(frame().contentWindow, { type: "jolly-ready" });
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    frames.show(null);
    frames.remove(MAP_TAB.id);

    assert.deepEqual(calls, [
      "focus map-1",
      "connect map-1",
      "disconnect map-1",
      "connect map-1",
      "focus null",
      "disconnect map-1"
    ]);
    for (const [message, transferred] of launches) {
      const ports = parseLaunchMessage(message)?.ports;
      assert.ok(ports?.catalog instanceof MessagePort);
      assert.ok(ports.console instanceof MessagePort);
      assert.deepEqual(transferred, [ports.catalog, ports.console]);
    }
    assert.strictEqual(launches.length, 2);
  });

  test("lets an editor frame read the keyboard layout", () => {
    editorFrames().show(MAP_TAB);

    assert.equal(frame().allow, "keyboard-map");
  });

  test("routes a frame's shell command with its tab id", () => {
    const received: Array<[ShellCommand, string]> = [];
    editorFrames({
      onShellCommand: (command, from) => {
        received.push([command, from]);
      }
    }).show(MAP_TAB);

    postFrom(frame().contentWindow, {
      type: "jolly-open-asset",
      target: "blockset-1"
    });
    postFrom(frame().contentWindow, {
      type: "jolly-unknown"
    });

    assert.deepEqual(received, [
      [
        {
          type: "jolly-open-asset",
          target: "blockset-1"
        },
        "map-1"
      ]
    ]);
  });

  test("launches with the reveal asked before the launch, then posts later reveals right away", () => {
    scope();
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const posted = recordPosts(frame());

    frames.reveal("map-1", "object:early");
    assert.equal(posted.length, 0);
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    frames.reveal("map-1", "object:later");
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    const messages = posted.map(([message]) => message);
    assert.equal(messages.length, 3);
    const [launch, later, relaunch] = messages;
    assert.equal(parseLaunchMessage(launch)?.reveal, "object:early");
    assert.deepEqual(later, { type: "jolly-reveal", key: "object:later" });
    assert.notEqual(parseLaunchMessage(relaunch), undefined);
    assert.equal(parseLaunchMessage(relaunch)?.reveal, undefined);
  });

  test("launches with the person to join asked before the launch, then posts later joins right away", () => {
    scope();
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const posted = recordPosts(frame());

    frames.joinPeer("map-1", "ada");
    postFrom(frame().contentWindow, { type: "jolly-ready" });
    frames.joinPeer("map-1", "bob");
    postFrom(frame().contentWindow, { type: "jolly-ready" });

    const [launch, later, relaunch] = posted.map(([message]) => message);
    assert.equal(parseLaunchMessage(launch)?.joinPeer, "ada");
    assert.deepEqual(later, { type: "jolly-join-peer", personId: "bob" });
    assert.notEqual(parseLaunchMessage(relaunch), undefined);
    assert.equal(parseLaunchMessage(relaunch)?.joinPeer, undefined);
  });

  test("dispose removes the frames", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);

    frames.dispose();

    assert.equal(document.querySelector("iframe"), null);
  });
});
