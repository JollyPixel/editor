// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PIXEL_ART_KIND,
  pixelArtAssetKind
} from "@jolly-pixel/asset.pixel-art";
import { GOLEM_KINDS as PIXEL_ART_GOLEM_KINDS } from "@jolly-pixel/asset.pixel-art/golem";
import {
  LockedByPeerError,
  UnknownEntryError
} from "@jolly-pixel/golem.kit";
import { TestStudio } from "@jolly-pixel/golem.kit/testing";
import { PEER_FIELD_LOCK_KEY } from "@jolly-pixel/network/client";
import { RectArea } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { GOLEM_KINDS } from "#src/golem/index.ts";
import {
  BlockNet,
  voxelModelAssetKind,
  type VoxelModelCommand
} from "#src/index.ts";
import {
  materialFieldLockPath,
  VOXEL_MODEL_PRESENCE_KEYS
} from "#src/network/presenceKeys.ts";
import {
  folderAdded,
  materialFolderAdded,
  TRANSFORM
} from "../helpers/commands.ts";

// CONSTANTS
const kWide = { x: 2, y: 1, z: 1 };

async function openWorkshop() {
  const studio = new TestStudio({
    kinds: [...GOLEM_KINDS, ...PIXEL_ART_GOLEM_KINDS]
  });
  const texture = studio.host(
    "models/robot.pixelart",
    pixelArtAssetKind({ defaultSize: { x: 32, y: 32 } })
  );
  const { id, room } = studio.host("models/robot.voxelmodel.json", voxelModelAssetKind());
  studio.dependencies.set(id, [{ id: texture.id, kind: PIXEL_ART_KIND }]);

  return {
    studio,
    room,
    textureId: texture.id,
    model: await studio.open(id, "voxelmodel")
  };
}

describe("VoxelModelAsset", () => {
  test("adds materials and blocks that use them, with the golem's block mark", async() => {
    const { model, room } = await openWorkshop();
    const shape = { type: "cylinder", sides: 8 } as const;
    const size = { x: 1, y: 4, z: 1 };

    await model.apply([folderAdded("Limbs")]);
    const [steel] = await model.addMaterials({
      materials: [{ name: "Steel", surface: { metalness: 1 } }]
    });
    await model.apply([materialFolderAdded("Metals")]);
    const [arm] = await model.addBlocks({
      parent: "Limbs",
      blocks: [{ name: "Arm", material: "Steel", shape, transform: { size } }]
    });
    await model.settled();

    const { nodes, materials } = model.read();
    assert.partialDeepStrictEqual(nodes.at(-1), {
      id: arm.id,
      parentId: "Limbs",
      name: "Arm",
      materialId: steel.id,
      shape,
      transform: { size }
    });
    assert.partialDeepStrictEqual(materials, [{ id: steel.id, name: "Steel", surface: { metalness: 1 } }]);
    assert.equal(room.presence[VOXEL_MODEL_PRESENCE_KEYS.block], arm.id);
    for (const input of [
      { blocks: [{ name: "Leg", material: "Gold" }] },
      { blocks: [{ name: "Leg", material: "Metals" }] },
      { parent: "Missing", blocks: [{ name: "Leg" }] }
    ]) {
      await assert.rejects(model.addBlocks(input), UnknownEntryError);
    }
  });

  test("pivots a block without a pivot on its shape's centre of mass, and resizes around it", async() => {
    const { model } = await openWorkshop();
    const shape = { type: "cone", sides: 8 } as const;
    const pinnedPivot = { x: 0.5, y: 0, z: 0 };
    const [spire, pinned, crate] = await model.addBlocks({
      blocks: [
        { name: "Spire", shape, transform: { size: { x: 1, y: 4, z: 1 } } },
        { name: "Pinned", shape, transform: { pivotOffset: pinnedPivot } },
        { name: "Crate" }
      ]
    });
    await model.settled();
    const { nodes } = model.tree;
    assert.deepEqual(nodes.block(spire.id)?.transform.pivotOffset, { x: 0, y: -1, z: 0 });
    assert.deepEqual(nodes.block(pinned.id)?.transform.pivotOffset, pinnedPivot);

    const resized = await model.resizeBlocks({
      blocks: [
        { block: "Spire", size: kWide },
        { block: pinned.id, size: kWide },
        { block: "Crate", size: { x: 1, y: 2, z: 1 } },
        { block: "Crate", size: kWide }
      ]
    });
    await model.settled();

    assert.deepEqual(
      [spire, pinned, crate].map(({ id }) => nodes.block(id)?.transform),
      [{ x: 0, y: -0.25, z: 0 }, pinnedPivot, { x: 0, y: 0, z: 0 }].map((pivotOffset) => {
        return { ...TRANSFORM, size: kWide, pivotOffset };
      })
    );
    const uv = nodes.block(crate.id)?.uv;
    assert.ok(uv);
    assert.partialDeepStrictEqual(uv.faces?.front, { width: 32, height: 16 });
    assert.deepEqual(resized[3], { id: crate.id, name: "Crate", uv: BlockNet.bounds(uv) });
    await assert.rejects(
      model.resizeBlocks({ blocks: [{ block: "Missing", size: kWide }] }),
      UnknownEntryError
    );
  });

  test("resizes several blocks at once without overlapping their faces", async() => {
    const { model } = await openWorkshop();
    await model.addBlocks({
      blocks: ["Floor", "Roof"].map((name) => {
        return { name, shape: { type: "plane" } };
      })
    });

    const [floor, roof] = await model.resizeBlocks({
      blocks: ["Floor", "Roof"].map((block) => {
        return { block, size: kWide };
      })
    });

    assert.deepEqual([floor.uv.width, roof.uv.width], [32, 32]);
    assert.equal(RectArea.from(floor.uv).intersects(roof.uv), false);
  });

  test("refuses to edit a block or a material field a person holds", async() => {
    const { model, room } = await openWorkshop();
    const [steel, iron] = await model.addMaterials({ materials: [{ name: "Steel" }, { name: "Iron" }] });
    const [arm] = await model.addBlocks({ blocks: [{ name: "Arm" }] });
    await model.settled();
    for (const [username, presence] of Object.entries({
      Watcher: {
        [VOXEL_MODEL_PRESENCE_KEYS.transformLock]: arm.id,
        [PEER_FIELD_LOCK_KEY]: materialFieldLockPath(steel.id, "color")
      },
      Namer: { [PEER_FIELD_LOCK_KEY]: materialFieldLockPath(iron.id, "name") }
    })) {
      room.addPeer({ clientId: username, role: "member", profile: { username }, presence });
    }

    const refused: [command: VoxelModelCommand, peer: string, label: string][] = [
      [{ action: "node-transformed", id: arm.id, transform: TRANSFORM }, "Watcher", "the transform of block"],
      [
        { action: "material-changed", id: steel.id, surface: { color: "#ff0000" } },
        "Watcher",
        "the color of material"
      ],
      [{ action: "material-removed", id: steel.id }, "Watcher", "the color of material"],
      [{ action: "material-renamed", id: iron.id, name: "Rust" }, "Namer", "the name of material"]
    ];
    for (const [command, peer, label] of refused) {
      await assert.rejects(model.apply([command]), (error) => {
        assert.ok(error instanceof LockedByPeerError);
        assert.equal(error.peer, peer);
        assert.ok(error.message.includes(label), error.message);

        return true;
      });
    }
    await model.apply([
      { action: "material-changed", id: steel.id, surface: { roughness: 0.5 } },
      { action: "reference-image-changed", image: null }
    ]);
  });

  test("lays new blocks' faces out apart on the texture, growing it when full", async() => {
    const { studio, model, textureId } = await openWorkshop();
    const pixels = await studio.open(textureId, "pixelart");

    const added = await model.addBlocks({
      blocks: Array.from({ length: 6 }, (_, index) => {
        return { name: `Block ${index}` };
      })
    });
    await model.settled();

    const { size } = pixels.read();
    const rects = Array.from(model.tree.nodes.blocks(), ({ uv }) => BlockNet.bounds(uv)).slice(-6);
    assert.ok(size.x * size.y > 32 * 32);
    assert.deepEqual(added.map(({ uv, shared }) => [uv, shared]), rects.map((rect) => [rect, false]));
    for (const [index, rect] of rects.entries()) {
      assert.ok(rect.x + rect.width <= size.x && rect.y + rect.height <= size.y);
      assert.ok(rects.slice(index + 1).every((other) => !RectArea.from(rect).intersects(other)));
    }
  });
});
