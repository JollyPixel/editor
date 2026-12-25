// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  BlockRegistry,
  type VoxelCoord
} from "@jolly-pixel/voxel.renderer";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { MapBlocksetsEvents } from "../../../../src/features/blocksets/MapBlocksets.ts";
import { CellRegion } from "../../../../src/features/placement/CellRegion.ts";
import { CopySource } from "../../../../src/features/placement/CopySource.ts";
import { MarqueePresence } from "../../../../src/features/placement/collaboration/MarqueePresence.ts";
import { PeerPlacements } from "../../../../src/features/placement/collaboration/PeerPlacements.ts";
import { Placement } from "../../../../src/features/placement/Placement.ts";
import { PlacementPreview } from "../../../../src/features/placement/PlacementPreview.ts";
import {
  LayerSource,
  TemplateSource
} from "../../../../src/features/placement/PlacementSource.ts";
import { RegionSource } from "../../../../src/features/placement/RegionSource.ts";
import { PeerEditContext } from "../../../../src/features/templates/editing/PeerEditContext.ts";
import {
  EditContext,
  PresenceStore
} from "../../../../src/state/index.ts";
import { sceneActor } from "../../../helpers/actors.ts";
import {
  createBlock,
  AtlasFixture
} from "../../../helpers/blockSources.ts";
import { createEditorMap } from "../../../helpers/editorMap.ts";
import {
  cell,
  createWorld
} from "../../../helpers/voxels.ts";

// CONSTANTS
const kPlacer = "alice";

class Replica {
  readonly world = createWorld({
    Draft: {
      "0,0,0": 1,
      "1,0,0": 1,
      "2,0,0": 1
    }
  });

  readonly room = new FakeRoom();
  readonly actor = sceneActor();
  readonly placements: PeerPlacements;

  constructor() {
    this.world.templates.createFromLayer("Draft", {
      id: "wall",
      name: "Wall"
    });
    this.placements = new PeerPlacements(this.actor, {
      room: this.room,
      world: this.world,
      blockRegistry: new BlockRegistry([createBlock({})]),
      sources: new AtlasFixture().sources,
      editorMap: createEditorMap(this.world),
      blocksets: new Emitter<MapBlocksetsEvents>(),
      peers: new PeerEditContext({
        world: this.world,
        context: new EditContext(),
        presence: new PresenceStore()
      })
    });
  }

  get preview(): PlacementPreview | undefined {
    const object = this.actor.node.object3D.getObjectByName(`peer-placement:${kPlacer}`);

    return object instanceof PlacementPreview ? object : undefined;
  }

  get shown(): number[][] | null {
    const { preview } = this;

    return preview?.visible ?
      [preview.marquee.position.toArray(), preview.marquee.copySizeTo().toArray()] :
      null;
  }

  capture(
    from: VoxelCoord,
    to: VoxelCoord
  ): RegionSource {
    const source = RegionSource.capture(this.world, "Draft", CellRegion.spanning(from, to));
    assert.ok(source);

    return source;
  }
}

function setup() {
  const placer = new Replica();
  const observer = new Replica();
  observer.room.addPeer(kPlacer);

  function relay(
    patches = placer.room.presencePatches.splice(0)
  ): void {
    assert.ok(patches.length > 0);
    for (const patch of patches) {
      observer.room.patchPeerPresence(kPlacer, JSON.parse(JSON.stringify(patch)));
    }
  }

  return {
    placer,
    observer,
    relay,
    publish: (
      value: Placement | MarqueePresence | null
    ): string[] => {
      placer.placements.publishLocal(value);
      const keys = placer.room.presencePatches.flatMap((patch) => Object.keys(patch));
      relay();

      return keys;
    }
  };
}

describe("PeerPlacements", () => {
  test("draws a peer's template placement, until the peer ends it or leaves", () => {
    const { observer, publish } = setup();

    publish(
      Placement.at(new TemplateSource("wall"), cell(4, 0, -1)).turnedBy({ rotation: 1 })
    );
    assert.deepEqual(observer.shown, [[4, 0, -2], [1, 1, 3]]);

    publish(null);
    assert.equal(observer.shown, null);

    observer.room.removePeer(kPlacer);
    assert.equal(observer.preview, undefined);
  });

  test("shows a template once the observer has it", () => {
    const { placer, observer, publish } = setup();
    const tower = {
      id: "tower",
      name: "Tower"
    };
    placer.world.templates.createFromLayer("Draft", tower);

    publish(Placement.at(new TemplateSource("tower"), cell(1, 0, 0)));
    assert.equal(observer.shown, null);

    observer.world.templates.createFromLayer("Draft", tower);
    assert.deepEqual(observer.shown, [[0, 0, 0], [3, 1, 1]]);
  });

  test("draws a peer's layer transform from the observer's copy of the layer", () => {
    const { placer, observer, publish } = setup();
    const source = LayerSource.capture(placer.world, "Draft");
    assert.ok(source);

    publish(Placement.at(source, { ...source.pivot, z: 5 }));

    assert.deepEqual(observer.shown, [[0, 0, 5], [3, 1, 1]]);
  });

  test("draws a peer's lifted region from the voxels it sent once, not its own cut copy", () => {
    const { placer, observer, publish } = setup();
    const source = placer.capture(cell(1, 0, -2), cell(4, 3, 2));
    observer.world.patchVoxels("Draft", source.erasePatch());
    const lifted = Placement.at(source, source.pivot);

    assert.deepEqual(publish(lifted), ["floating", "placement"]);
    assert.deepEqual(publish(lifted.movedTo({ ...source.pivot, z: 5 })), ["placement"]);

    assert.deepEqual(observer.shown, [[1, 0, 5], [2, 1, 1]]);
  });

  test("hides a peer's region placement until its voxels arrive", () => {
    const { placer, observer, relay } = setup();
    const source = placer.capture(cell(0, 0, 0), cell(0, 0, 0));

    placer.placements.publishLocal(Placement.at(source, source.pivot));
    const [regionPatch, placementPatch] = placer.room.presencePatches.splice(0);
    relay([placementPatch]);
    assert.equal(observer.shown, null);

    relay([regionPatch]);
    assert.notEqual(observer.shown, null);
  });

  test("draws a peer's pasted copy from the voxels it sent once, then swaps them for the next", () => {
    const { placer, observer, publish } = setup();
    const wall = placer.world.templates.get("wall");
    assert.ok(wall);
    const first = Placement.at(CopySource.fromSnapshot(wall), cell(5, 0, 5));

    publish(first);
    assert.deepEqual(publish(first.movedTo(cell(5, 2, 5))), ["placement"]);
    assert.deepEqual(observer.shown, [[4, 2, 5], [3, 1, 1]]);

    const turned = wall.transformed(first.turnedBy({ rotation: 1 }).transform);
    publish(Placement.at(CopySource.fromSnapshot(turned), cell(0, 0, 0)));
    assert.deepEqual(observer.shown?.[1], [1, 1, 3]);
  });

  test("outlines a peer's marquee while it is being drawn", () => {
    const { observer, publish } = setup();

    publish(new MarqueePresence("Draft", CellRegion.spanning(cell(-1, 0, 2), cell(3, 1, 0))));

    assert.deepEqual(observer.shown, [[-1, 0, 0], [5, 2, 3]]);
  });
});
