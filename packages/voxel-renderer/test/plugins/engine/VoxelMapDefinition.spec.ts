// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { VoxelMapAnchorKey } from "../../../src/plugins/engine/VoxelMapAnchors.ts";
import { VoxelMapDefinition } from "../../../src/plugins/engine/VoxelMapDefinition.ts";
import type { VoxelMapSource } from "../../../src/plugins/engine/VoxelMapSource.ts";
import { VoxelDocument } from "../../../src/document/VoxelDocument.ts";
import type { VoxelView } from "../../../src/view/VoxelView.ts";
import { makeActor } from "../../helpers/engineActor.ts";

// CONSTANTS
const kMapReference: AssetReferenceData = {
  id: "map-1",
  kind: "voxelmap"
};

interface MapSourceProbe {
  source: VoxelMapSource;
  attached: VoxelView[];
  detached: VoxelView[];
}

function makeMapSource(): MapSourceProbe {
  const probe: MapSourceProbe = {
    source: {
      document: new VoxelDocument({ layers: ["Ground", "Roof"] }),
      attach: (view) => {
        probe.attached.push(view);

        return () => void probe.detached.push(view);
      }
    },
    attached: [],
    detached: []
  };

  return probe;
}

function createMap(
  map: VoxelMapSource | null,
  data: Systems.JSONObject = {},
  mode: Systems.SceneMode = "edit",
  definition = new VoxelMapDefinition()
) {
  const resolved: AssetReferenceData[] = [];
  const renderer = definition.create(
    makeActor(),
    definition.parse(data),
    {
      mode,
      preview: false,
      bindings: Systems.ComponentBindings.NONE,
      assets: new Systems.ComponentAssets(
        definition.assets,
        { map: map === null ? null : kMapReference },
        {
          resolve: <TValue>(reference: AssetReferenceData): TValue => {
            resolved.push(reference);

            return map as TValue;
          }
        }
      )
    }
  );

  return { definition, renderer, resolved };
}

describe("VoxelMapDefinition", () => {
  it("parses missing or invalid fields to their defaults", () => {
    const definition = new VoxelMapDefinition();

    assert.deepStrictEqual(
      definition.parse({
        castShadow: "yes",
        layers: ["Ground"]
      }),
      {
        castShadow: false,
        receiveShadow: false,
        ambientOcclusion: 0,
        singleDrawMaxFaces: "project",
        regions: "project",
        collision: false,
        layers: {}
      }
    );
    assert.deepStrictEqual(
      definition.parse({ layers: { Ground: false, Roof: 1 } }).layers,
      { Ground: false }
    );
  });

  it("resets a map override when the project layout is selected", () => {
    const { definition, renderer } = createMap(makeMapSource().source, { regions: "xy" });
    assert.ok(renderer);
    assert.equal(renderer.view.rendering.regions, "xy");

    definition.apply(renderer, definition.parse({ regions: "project" }));
    assert.equal(renderer.view.rendering.regions, "off");
    renderer.destroy();
  });

  it("creates nothing while the map slot is empty", () => {
    const { renderer, resolved } = createMap(null);

    assert.strictEqual(renderer, null);
    assert.deepStrictEqual(resolved, []);
  });

  it("draws the map document and keeps its view attached until destroyed", () => {
    const probe = makeMapSource();
    const { renderer, resolved } = createMap(probe.source, {
      castShadow: true,
      ambientOcclusion: 0.75,
      singleDrawMaxFaces: 64,
      layers: { Roof: false }
    });
    assert.ok(renderer);

    assert.deepStrictEqual(resolved, [kMapReference]);
    assert.strictEqual(renderer.document, probe.source.document);
    assert.deepStrictEqual(probe.attached, [renderer.view]);
    assert.strictEqual(renderer.view.lighting.castShadow, true);
    assert.strictEqual(renderer.view.lighting.receiveShadow, false);
    assert.strictEqual(renderer.view.lighting.ambientOcclusion, 0.75);
    assert.strictEqual(renderer.view.rendering.singleDrawMaxFaces, 64);
    assert.deepStrictEqual(
      [...renderer.view.layerVisibility.overrides],
      [["Roof", false]]
    );

    renderer.destroy();

    assert.deepStrictEqual(probe.detached, [renderer.view]);
  });

  it("builds the colliders of a map whose collision is on, in play mode only", () => {
    const colliding: Actor<any>[] = [];
    const definition = new VoxelMapDefinition({
      collider: (actor) => () => {
        colliding.push(actor);

        return {
          rebuildChunk: () => undefined,
          removeChunk: () => undefined,
          dispose: () => undefined
        };
      }
    });
    const cases = [
      [{ collision: true }, "play"],
      [{ collision: true }, "edit"],
      [{ collision: false }, "play"]
    ] as const;

    const actors = cases.map(([data, mode]) => {
      const { renderer } = createMap(makeMapSource().source, data, mode, definition);

      return renderer?.actor;
    });

    assert.deepStrictEqual(colliding, [actors[0]]);
  });

  it("apply replaces the layer overrides, shadow flags and ambient occlusion", () => {
    const { definition, renderer } = createMap(makeMapSource().source, {
      castShadow: true,
      receiveShadow: true,
      ambientOcclusion: 0.5,
      layers: { Ground: false, Roof: false }
    });
    assert.ok(renderer);

    definition.apply(renderer, definition.parse({
      layers: { Roof: true }
    }));

    assert.strictEqual(renderer.view.lighting.castShadow, false);
    assert.strictEqual(renderer.view.lighting.receiveShadow, false);
    assert.strictEqual(renderer.view.lighting.ambientOcclusion, 0);
    assert.deepStrictEqual(
      [...renderer.view.layerVisibility.overrides],
      [["Roof", true]]
    );
  });

  it("anchors only the layers and objects marked as anchors", () => {
    const probe = makeMapSource();
    const { world } = probe.source.document;
    world.updateLayer("Ground", { anchor: true });
    world.placeLayer("Ground", { x: 4, y: 2, z: 0 });
    world.objectLayers.add("Points");
    world.objectLayers.addObject("Points", {
      id: "spawn",
      name: "Spawn",
      x: 1,
      y: 3,
      z: 5,
      width: 2,
      height: 4,
      rotation: 90,
      visible: true,
      anchor: true
    });
    world.objectLayers.addObject("Points", {
      id: "rock",
      name: "Rock",
      x: 0,
      y: 0,
      z: 0,
      visible: true
    });
    const { definition, renderer } = createMap(probe.source);
    assert.ok(renderer);
    const ground = world.findLayer("Ground");
    assert.ok(ground);

    assert.deepStrictEqual([...definition.anchors(renderer).list()], [
      {
        key: `layer:${ground.id}`,
        label: "Ground",
        kind: "layer",
        pose: {
          position: { x: 4, y: 2, z: 0 },
          rotation: { x: 0, y: 0, z: 0 }
        }
      },
      {
        key: "object:spawn",
        label: "Spawn",
        kind: "object",
        pose: {
          position: { x: 2, y: 3, z: 7 },
          rotation: { x: 0, y: 90, z: 0 }
        }
      }
    ]);
  });

  it("parses an anchor key back to its layer or object id and refuses any other key", () => {
    assert.deepStrictEqual(
      VoxelMapAnchorKey.parse("layer:ground-id"),
      VoxelMapAnchorKey.layer("ground-id")
    );
    assert.deepStrictEqual(
      VoxelMapAnchorKey.parse("object:a:b"),
      VoxelMapAnchorKey.object("a:b")
    );
    assert.strictEqual(VoxelMapAnchorKey.object("spawn").toString(), "object:spawn");
    for (const key of ["spawn", "layer:", "voxel:1", ":spawn"]) {
      assert.strictEqual(VoxelMapAnchorKey.parse(key), null, key);
    }
  });

  it("notifies anchor listeners of layer and object changes, not voxel edits", () => {
    const probe = makeMapSource();
    const { world } = probe.source.document;
    world.updateLayer("Ground", { anchor: true });
    const { definition, renderer } = createMap(probe.source);
    assert.ok(renderer);
    const anchors = definition.anchors(renderer);
    let notified = 0;
    const unsubscribe = anchors.subscribe(() => notified++);

    world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 0 }, blockId: 1 });
    assert.strictEqual(notified, 0);

    world.placeLayer("Ground", { x: 0, y: 6, z: 0 });
    assert.strictEqual(notified, 1);
    assert.deepStrictEqual(
      [...anchors.list()].map(({ pose }) => pose.position),
      [{ x: 0, y: 6, z: 0 }]
    );

    unsubscribe();
    world.updateLayer("Ground", { anchor: false });
    assert.strictEqual(notified, 1);
    assert.deepStrictEqual([...anchors.list()], []);
  });
});
