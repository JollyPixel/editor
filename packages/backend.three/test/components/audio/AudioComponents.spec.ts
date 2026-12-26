// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { Actor } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { Sound } from "../../../src/audio/Sound.ts";
import { AudioListenerDefinition } from "../../../src/components/audio/AudioListenerDefinition.ts";
import { AudioSourceComponent } from "../../../src/components/audio/AudioSourceComponent.ts";
import { AudioSourceDefinition } from "../../../src/components/audio/AudioSourceDefinition.ts";
import { AudioZoneComponent } from "../../../src/components/audio/AudioZoneComponent.ts";
import { AudioZoneDefinition } from "../../../src/components/audio/AudioZoneDefinition.ts";
import { AudioZoneOutline } from "../../../src/components/audio/AudioZoneOutline.ts";
import { AudioZoneShape } from "../../../src/components/audio/AudioZoneShape.ts";
import {
  fakeAudioBuffer,
  installFakeAudioContext
} from "../../helpers/audio/FakeAudioContext.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";

describe("Components.AudioSourceDefinition", () => {
  test("plays on start from the actor position, in play mode only", () => {
    const definition = new AudioSourceDefinition();
    const sound = new Sound(fakeAudioBuffer(), { volume: 0.5 });
    for (const mode of ["play", "edit"] as const) {
      installFakeAudioContext();
      const actor = createTestWorld().createActor();
      const component = definition.create(
        actor,
        definition.parse({ playOnStart: true, volume: 0.5 }),
        createTestContext(definition, { sound }, mode)
      );
      component.start();

      assert.strictEqual(component.instance === null, mode === "edit");
      if (component.instance !== null) {
        assert.strictEqual(component.instance.audio.parent, actor.node.object3D);
        assert.strictEqual(component.instance.volume, 0.25);
      }
    }
  });
});

describe("Components.AudioSourceComponent", () => {
  test("plays flat unless spatial, paused and stopped with its component", () => {
    installFakeAudioContext();
    const source = createTestWorld().createActor().addComponentAndGet(AudioSourceComponent, {
      spatial: false
    });
    assert.strictEqual(source.play(), null);
    source.sound = new Sound(fakeAudioBuffer());
    const instance = source.play();
    assert.ok(instance);
    assert.strictEqual(instance.audio.parent, null);

    source.pause();
    assert.deepStrictEqual([instance.state, source.playing], ["paused", false]);
    source.resume();
    assert.strictEqual(source.playing, true);
    source.destroy();
    assert.strictEqual(instance.state, "stopped");
  });
});

describe("Components.AudioListenerDefinition", () => {
  test("hears from its actor until it is destroyed", () => {
    installFakeAudioContext();
    const world = createTestWorld();
    const actor = world.createActor("ears");
    const definition = new AudioListenerDefinition();
    const component = definition.create(actor);
    assert.ok(definition.owns(component));
    assert.strictEqual(world.audio.listener.parent, actor.node.object3D);

    component.destroy();
    assert.strictEqual(world.audio.listener.parent, null);
  });
});

describe("Components.AudioZoneShape", () => {
  test("measures zero inside and the world distance to the surface outside", () => {
    const size = { x: 4, y: 4, z: 4 };
    const scaled = new THREE.Matrix4().makeScale(2, 2, 2).setPosition(10, 0, 0);
    for (const [shape, matrix, point, expected] of [
      ["box", scaled, [13, 3, -3], 0],
      ["box", scaled, [16, 0, 0], 2],
      ["sphere", new THREE.Matrix4(), [0, 1, 0], 0],
      ["sphere", new THREE.Matrix4(), [0, 5, 0], 3]
    ] as const) {
      const distance = new AudioZoneShape({ shape, size, radius: 2 })
        .distanceTo(new THREE.Vector3(...point), matrix);

      assert.ok(Math.abs(distance - expected) < 1e-9, `${shape} ${point}: ${distance}`);
    }
  });

  test("outlines a sphere at its radius on the three axes", () => {
    const outline = new AudioZoneShape({ shape: "sphere", size: { x: 1, y: 1, z: 1 }, radius: 2 }).outline();
    outline.computeBoundingBox();
    const size = outline.boundingBox?.getSize(new THREE.Vector3());

    assert.ok(size && size.distanceTo({ x: 4, y: 4, z: 4 }) < 1e-6);
  });
});

describe("Components.AudioZoneComponent", () => {
  test("plays a trigger sound while the target actor is inside and reports each crossing", () => {
    installFakeAudioContext();
    const world = createTestWorld();
    const player = world.createActor("player");
    const component = world.createActor("zone").addComponentAndGet(AudioZoneComponent, {
      mode: "trigger",
      target: "player",
      sound: new Sound(fakeAudioBuffer())
    });
    const crossings: [string, Actor<any> | null][] = [];
    component.entered.connect((target) => crossings.push(["entered", target]));
    component.exited.connect((target) => crossings.push(["exited", target]));
    player.transform.local.position = { x: 1, y: 0, z: 0 };
    component.update();
    const played = component.instance;
    component.update();
    player.transform.local.position = { x: 10, y: 0, z: 0 };
    component.update();

    assert.deepStrictEqual(crossings, [["entered", player], ["exited", player]]);
    assert.strictEqual(played?.state, "stopped");
    assert.strictEqual(component.instance, null);
  });

  test("grows around its target once configured, and stays silent without one", () => {
    installFakeAudioContext();
    const world = createTestWorld();
    const player = world.createActor("player");
    player.transform.local.position = { x: 10, y: 0, z: 0 };
    const component = world.createActor("zone").addComponentAndGet(AudioZoneComponent, {
      mode: "trigger",
      shape: "sphere",
      target: "nobody",
      sound: new Sound(fakeAudioBuffer())
    });
    component.configure({ radius: 20 }).update();
    assert.deepStrictEqual([component.inside, component.instance], [false, null]);

    component.configure({ target: "player" }).update();
    const { instance } = component;
    assert.strictEqual(component.inside, true);
    component.destroy();
    assert.strictEqual(instance?.state, "stopped");
  });

  test("fades an ambient sound with the listener distance and stops it past the falloff", () => {
    installFakeAudioContext();
    const world = createTestWorld();
    const component = world.createActor("zone").addComponentAndGet(AudioZoneComponent, {
      falloff: 4,
      volume: 0.5,
      sound: new Sound(fakeAudioBuffer())
    });
    world.audio.listener.position.set(3, 0, 0);
    component.update();
    const { instance } = component;
    assert.strictEqual(instance?.settings.loop, true);
    assert.strictEqual(instance.volume, 0.375);

    world.audio.listener.position.set(20, 0, 0);
    component.update();
    assert.strictEqual(instance.state, "stopped");
    assert.strictEqual(component.instance, null);
  });
});

describe("Components.AudioZoneDefinition", () => {
  const definition = new AudioZoneDefinition();

  test("runs a live zone in play mode, reading back its settings", () => {
    installFakeAudioContext();
    const data = definition.parse({ shape: "sphere", radius: 3 });
    const live = definition.create(
      createTestWorld().createActor(),
      data,
      createTestContext(definition, {}, "play")
    );

    assert.ok(live instanceof AudioZoneComponent);
    assert.ok(definition.owns(live));
    assert.strictEqual(live.shape.settings.radius, 3);
    assert.deepEqual(definition.capture(live), data);
  });

  test("draws the outline in the zone color and repaints it when the color changes", () => {
    installFakeAudioContext();
    const zone = createTestWorld().createActor();
    const outline = definition.create(
      zone,
      definition.parse({ color: "#ff8800" }),
      createTestContext(definition)
    );
    const lines = zone.node.object3D.getObjectByName("AudioZoneOutline");
    assert.ok(outline instanceof AudioZoneOutline);
    assert.ok(definition.owns(outline));
    assert.ok(lines instanceof THREE.LineSegments);
    assert.strictEqual(lines.material.color.getHexString(), "ff8800");

    definition.apply(outline, definition.parse({ color: "#00ff00" }));
    assert.strictEqual(lines.material.color.getHexString(), "00ff00");
    const disposals = [countDisposals(lines.geometry), countDisposals(lines.material)];
    outline.destroy();
    assert.strictEqual(lines.parent, null);
    assert.deepStrictEqual(disposals.map((count) => count()), [1, 1]);
  });
});
