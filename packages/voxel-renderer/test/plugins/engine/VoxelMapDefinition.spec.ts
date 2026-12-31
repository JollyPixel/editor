// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Systems,
  type Actor
} from "@jolly-pixel/ecs";
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { VoxelMapAnchorKey } from "../../../src/plugins/engine/VoxelMapAnchors.ts";
import { VoxelMapDefinition } from "../../../src/plugins/engine/VoxelMapDefinition.ts";
import { VoxelDocument } from "../../../src/document/VoxelDocument.ts";
import type { VoxelView } from "../../../src/view/VoxelView.ts";
import { makeActor } from "../../helpers/engineActor.ts";
import { makeObject } from "../../helpers/fakes.ts";
import { placeCube } from "../../helpers/view.ts";

// CONSTANTS
const kMapReference: AssetReferenceData = {
  id: "map-1",
  kind: "voxelmap"
};

interface CreateMapOptions {
  data?: Systems.JSONObject;
  mode?: Systems.SceneMode;
  definition?: VoxelMapDefinition;
  reference?: AssetReferenceData | null;
}

function createMap(
  options: CreateMapOptions = {}
) {
  const {
    data = {},
    mode = "edit",
    definition = new VoxelMapDefinition(),
    reference = kMapReference
  } = options;
  const document = new VoxelDocument({ layers: ["Ground", "Roof"] });
  const resolved: AssetReferenceData[] = [];
  const attached = new Set<VoxelView>();
  const source = {
    document,
    attach(view: VoxelView) {
      attached.add(view);

      return () => void attached.delete(view);
    }
  };
  const renderer = definition.create(
    makeActor(),
    definition.parse(data),
    {
      mode,
      preview: false,
      bindings: Systems.ComponentBindings.NONE,
      assets: new Systems.ComponentAssets(
        definition.assets,
        { map: reference },
        {
          resolve: <TValue>(asset: AssetReferenceData): TValue => {
            resolved.push(asset);

            return source as TValue;
          }
        }
      )
    }
  );

  return { definition, document, resolved, attached, renderer };
}

function createRenderer(
  options?: CreateMapOptions
) {
  const { renderer, ...map } = createMap(options);
  assert.ok(renderer);

  return { ...map, renderer, view: renderer.view };
}

describe("VoxelMapDefinition", () => {
  it("parses missing or invalid fields to their defaults", () => {
    const definition = new VoxelMapDefinition();
    assert.deepEqual(definition.parse({ castShadow: "yes", layers: ["Ground"] }), {
      castShadow: false,
      receiveShadow: false,
      ambientOcclusion: 0,
      singleDrawMaxFaces: "project",
      regions: "project",
      collision: false,
      layers: {}
    });
    assert.deepEqual(
      definition.parse({ layers: { Ground: false, Roof: 1 } }).layers,
      { Ground: false }
    );
  });

  it("creates nothing while the map slot is empty", () => {
    const { renderer, resolved } = createMap({ reference: null });
    assert.equal(renderer, null);
    assert.deepEqual(resolved, []);
  });

  it("draws the map document and keeps its view attached until destroyed", () => {
    const { renderer, view, document, resolved, attached } = createRenderer();
    assert.deepEqual(resolved, [kMapReference]);
    assert.equal(renderer.document, document);
    assert.deepEqual([...attached], [view]);
    renderer.actor.removeComponent(renderer);
    renderer.actor.world.sceneManager.endFrame();
    assert.equal(attached.size, 0);
  });

  it("applies its fields to the view when created and when edited", () => {
    const { definition, renderer, view } = createRenderer({
      data: {
        castShadow: true,
        ambientOcclusion: 0.75,
        singleDrawMaxFaces: 64,
        regions: "xy",
        layers: { Ground: false, Roof: false }
      }
    });

    function readFields() {
      const { castShadow, receiveShadow, ambientOcclusion } = view.lighting;

      return {
        castShadow,
        receiveShadow,
        ambientOcclusion,
        regions: view.rendering.regions,
        layers: Object.fromEntries(view.layerVisibility.overrides)
      };
    }

    assert.equal(view.rendering.singleDrawMaxFaces, 64);
    assert.deepEqual(readFields(), {
      castShadow: true,
      receiveShadow: false,
      ambientOcclusion: 0.75,
      regions: "xy",
      layers: { Ground: false, Roof: false }
    });
    definition.apply(renderer, definition.parse({ receiveShadow: true, layers: { Roof: true } }));
    assert.deepEqual(readFields(), {
      castShadow: false,
      receiveShadow: true,
      ambientOcclusion: 0,
      regions: "off",
      layers: { Roof: true }
    });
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
    const [playing] = ([[true, "play"], [true, "edit"], [false, "play"]] as const).map(
      ([collision, mode]) => createRenderer({ data: { collision }, mode, definition }).renderer
    );
    assert.deepEqual(colliding, [playing.actor]);
  });
});

describe("VoxelMapDefinition anchors", () => {
  it("lists only the layers and objects marked as anchors", () => {
    const { definition, renderer, document: { world } } = createRenderer();
    world.updateLayer("Ground", { anchor: true });
    world.placeLayer("Ground", { x: 4, y: 2, z: 0 });
    world.objectLayers.add("Points");
    world.objectLayers.addObject("Points", makeObject({
      id: "spawn",
      x: 1,
      y: 3,
      z: 5,
      width: 2,
      height: 4,
      rotation: 90,
      anchor: true
    }));
    world.objectLayers.addObject("Points", makeObject({ id: "rock" }));
    assert.deepEqual([...definition.anchors(renderer).list()], [
      {
        key: `layer:${world.findLayer("Ground")?.id}`,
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
    for (const key of [VoxelMapAnchorKey.layer("ground-id"), VoxelMapAnchorKey.object("a:b")]) {
      assert.deepEqual(VoxelMapAnchorKey.parse(key.toString()), key);
    }
    assert.equal(VoxelMapAnchorKey.object("spawn").toString(), "object:spawn");
    for (const key of ["spawn", "layer:", "voxel:1", ":spawn"]) {
      assert.equal(VoxelMapAnchorKey.parse(key), null, key);
    }
  });

  it("notifies listeners of layer and object changes, not voxel edits", () => {
    const { definition, renderer, view, document: { world } } = createRenderer();
    world.updateLayer("Ground", { anchor: true });
    const anchors = definition.anchors(renderer);
    let notified = 0;
    const unsubscribe = anchors.subscribe(() => notified++);
    placeCube(view, "Ground", { x: 0, y: 0, z: 0 });
    assert.equal(notified, 0);
    world.placeLayer("Ground", { x: 0, y: 6, z: 0 });
    assert.equal(notified, 1);
    world.objectLayers.add("Points");
    world.objectLayers.addObject("Points", makeObject());
    assert.ok(notified > 1);
    const { length } = [...anchors.list()];
    assert.equal(length, 1);
    unsubscribe();
    const last = notified;
    world.updateLayer("Ground", { anchor: false });
    assert.equal(notified, last);
    assert.deepEqual([...anchors.list()], []);
  });
});
