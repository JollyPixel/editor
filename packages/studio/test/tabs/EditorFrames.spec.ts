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
  type LaunchIdentity
} from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import {
  disposeFrames,
  editorFrames,
  frame,
  FRAME_ORIGIN,
  launchFrame,
  postFrom,
  postFromFrame,
  recordPosts
} from "../helpers/editorFrames.ts";
import { MAP_TAB } from "../helpers/editorTabs.ts";

afterEach(() => {
  disposeFrames();
  document.head.replaceChildren();
});

describe("EditorFrames", () => {
  test("answers its own frame's ready message with the launch and the page appearance", () => {
    const scope = document.createElement("jolly-scope");
    scope.setAttribute("theme", "dark");
    scope.setAttribute("density", "comfortable");
    document.body.append(scope);
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const posted = recordPosts();

    postFrom(window, { type: "jolly-ready" });
    launchFrame();

    assert.equal(posted.length, 1);
    const { ports, ...launch } = parseLaunchMessage(posted[0]) ?? assert.fail("no launch");
    assert.deepEqual(Object.keys(ports), ["catalog"]);
    assert.deepEqual(launch, {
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
    });
    assert.equal(frame().allow, "keyboard-map");
    frames.dispose();
    assert.equal(document.querySelector("iframe"), null);
  });

  test("launches with the sync socket of the project the page belongs to", () => {
    const base = document.createElement("base");
    base.href = "/p/castle/";
    document.head.append(base);
    editorFrames().show(MAP_TAB);
    const posted = recordPosts();

    launchFrame();

    assert.equal(parseLaunchMessage(posted[0])?.socket, `${FRAME_ORIGIN}/p/castle/ws-sync`);
  });

  test("launches every frame as the shell's current peer", () => {
    const alice: LaunchIdentity = {
      username: "alice",
      peerId: "peer-alice"
    };
    const drawn = {
      ...alice,
      avatar: "/api/accounts/peer-alice/avatar?v=2"
    };
    let identity = alice;
    editorFrames({ identity: () => identity }).show(MAP_TAB);
    const posted = recordPosts();

    launchFrame();
    identity = drawn;
    launchFrame();

    assert.deepEqual(
      posted.map((message) => parseLaunchMessage(message)?.identity),
      [alice, drawn]
    );
  });

  test("hands each launch a catalog and a console port, and stops the previous ones", () => {
    const calls: string[] = [];
    const served: MessagePort[] = [];
    const frames = editorFrames({
      share: {
        serve: (connector) => {
          const launch = served.push(connector);
          calls.push(`serve ${launch}`);

          return () => calls.push(`stop ${launch}`);
        }
      },
      consoles: {
        connect: (id) => {
          calls.push(`connect ${id}`);

          return () => calls.push(`disconnect ${id}`);
        },
        focus: (id) => calls.push(`focus ${id}`)
      }
    });
    frames.show(MAP_TAB);
    const transferred: Transferable[] = [];
    const posted = recordPosts(frame().contentWindow, transferred);

    launchFrame();
    assert.deepEqual(calls.splice(0).sort(), ["connect map-1", "focus map-1", "serve 1"]);
    launchFrame();
    assert.deepEqual(calls.splice(0).sort(), [
      "connect map-1",
      "disconnect map-1",
      "serve 2",
      "stop 1"
    ]);
    frames.show(null);
    frames.remove(MAP_TAB.id);
    assert.deepEqual(calls.sort(), ["disconnect map-1", "focus null", "stop 2"]);

    const ports = posted.flatMap((message) => {
      const launch = parseLaunchMessage(message);

      return launch === undefined ? [] : [launch.ports.catalog, launch.ports.console];
    });
    assert.equal(ports.length, 4);
    assert.ok(ports.every((port) => port instanceof MessagePort));
    assert.deepEqual(transferred, ports);
  });

  test("routes a frame's shell command with its tab id", () => {
    const received: unknown[] = [];
    editorFrames({
      onShellCommand: (...args) => received.push(args)
    }).show(MAP_TAB);
    const command = {
      type: "jolly-open-asset",
      target: "blockset-1"
    };

    postFromFrame(command);
    postFromFrame({ type: "jolly-unknown" });

    assert.deepEqual(received, [[command, "map-1"]]);
  });

  test("launches with what was asked before it, then posts later ones right away", () => {
    const frames = editorFrames();
    frames.show(MAP_TAB);
    const posted = recordPosts();

    frames.reveal("map-1", "object:early");
    frames.joinPeer("map-1", "ada");
    frames.view("map-1", "release");
    frames.followPeer("map-1", "ada");
    assert.equal(posted.length, 0);
    launchFrame();
    frames.reveal("map-1", "object:later");
    frames.joinPeer("map-1", "bob");
    frames.view("map-1", "draft");
    frames.followPeer("map-1", null);
    launchFrame();

    const [launch, ...later] = posted;
    const relaunch = later.pop();
    assert.partialDeepStrictEqual(parseLaunchMessage(launch), {
      reveal: "object:early",
      joinPeer: "ada",
      tag: "release",
      followPeer: "ada"
    });
    assert.deepEqual(later, [
      { type: "jolly-reveal", key: "object:later" },
      { type: "jolly-join-peer", personId: "bob" },
      { type: "jolly-view", tag: "draft" },
      { type: "jolly-follow-peer", personId: null }
    ]);
    const relaunched = parseLaunchMessage(relaunch);
    assert.ok(relaunched);
    assert.deepEqual(
      [relaunched.reveal, relaunched.joinPeer, relaunched.followPeer],
      [undefined, undefined, undefined]
    );
  });
});
