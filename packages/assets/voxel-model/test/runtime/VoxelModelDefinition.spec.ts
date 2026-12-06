// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { RenderHints, Systems } from "@jolly-pixel/ecs";
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  ModelDocument,
  VOXEL_MODEL_KIND
} from "#src/network/client.ts";
import { VoxelModelDefinition } from "#src/runtime/VoxelModelDefinition.ts";
import { ModelView } from "#src/runtime/ModelView.ts";
import {
  VOXEL_MODEL_SOURCE,
  type VoxelModelSource
} from "#src/runtime/VoxelModelSource.ts";
import {
  makeActor,
  type FrameRequests
} from "../helpers/engineActor.ts";

// CONSTANTS
const kModelReference: AssetReferenceData = {
  id: "model-1",
  kind: VOXEL_MODEL_KIND
};
const kTextureSize = { x: 64, y: 64 };

function makeModelSource() {
  const document = new ModelDocument();
  const texture = {
    map: new THREE.Texture(),
    size: () => kTextureSize
  };
  const probe = {
    document,
    created: [] as ModelView[],
    disposed: [] as ModelView[],
    baked: [] as boolean[],
    source: {
      createView: (options) => {
        probe.baked.push(options.baked);
        const view: ModelView = new ModelView({
          document,
          texture,
          requestFrame: options.requestFrame,
          onDispose: () => void probe.disposed.push(view)
        });
        probe.created.push(view);

        return view;
      }
    } satisfies VoxelModelSource
  };

  return probe;
}

function createModel(
  source: VoxelModelSource | null,
  data: Systems.JSONObject = {},
  frames?: FrameRequests,
  render: RenderHints = RenderHints.NONE
) {
  const definition = new VoxelModelDefinition();
  const actor = Object.assign(makeActor(frames), { render });
  const renderer = definition.create(
    actor,
    definition.parse(data),
    {
      mode: "edit",
      assets: new Systems.ComponentAssets(
        definition.assets,
        { model: source === null ? null : kModelReference },
        {
          resolve: <TValue>(): TValue => source as TValue
        }
      )
    }
  );

  return { actor, definition, renderer };
}

describe("VoxelModelDefinition", () => {
  it("serves voxel models to the VoxelModel component slot", () => {
    assert.equal(VOXEL_MODEL_SOURCE.kind.value, VOXEL_MODEL_KIND);
  });

  it("parses missing or invalid fields to their defaults", () => {
    const definition = new VoxelModelDefinition();

    assert.deepEqual(
      definition.parse({ castShadow: "yes" }),
      { castShadow: false, receiveShadow: false }
    );
  });

  it("builds nothing until a model is picked", () => {
    const { renderer } = createModel(null);

    assert.equal(renderer, null);
  });

  it("draws the picked model under the actor and lets it go on destroy", () => {
    const probe = makeModelSource();
    const frames = { invalidations: 0 };
    const { actor, renderer } = createModel(probe.source, {}, frames);
    assert.ok(renderer);

    renderer.awake();
    frames.invalidations = 0;
    probe.document.addBlock({ name: "Body" });

    assert.deepEqual(probe.created, [renderer.view]);
    assert.deepEqual(probe.baked, [false]);
    assert.equal(renderer.view.root.parent, actor.node.object3D);
    assert.equal(frames.invalidations, 1);

    renderer.destroy();

    assert.deepEqual(probe.disposed, [renderer.view]);
    assert.equal(renderer.view.root.parent, null);
  });

  it("asks for a baked view on a static actor", () => {
    const probe = makeModelSource();

    createModel(probe.source, {}, undefined, new RenderHints(true, false));

    assert.deepEqual(probe.baked, [true]);
  });

  it("captures the settings it was given and applies edits", () => {
    const { definition, renderer } = createModel(
      makeModelSource().source,
      { castShadow: true }
    );
    assert.ok(renderer);

    assert.deepEqual(
      definition.capture(renderer),
      { castShadow: true, receiveShadow: false }
    );

    definition.apply(renderer, { castShadow: false, receiveShadow: true });

    assert.deepEqual(
      definition.parse(definition.capture(renderer)),
      { castShadow: false, receiveShadow: true }
    );
  });
});
