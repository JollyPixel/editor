// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  ChunkMaterialCache,
  type ChunkMaterialCacheOptions
} from "../../../src/view/shading/ChunkMaterialCache.ts";
import {
  BlockSurface,
  type BlockSurfaceOptions
} from "../../../src/document/blocks/index.ts";
import { ChunkGeometryKey, FaceTemplateTable } from "../../../src/view/meshing/index.ts";
import {
  MaterialGroupList,
  type MaterialGroupJSON
} from "../../../src/document/materials/index.ts";
import { BlocksetAtlases } from "../../../src/view/atlases/index.ts";
import { AtlasAverages } from "../../../src/view/atlases/AtlasAverages.ts";
import { makeAtlasDef, registerAtlas } from "../../helpers/atlas.ts";
import { mockTexture, readableTexture } from "../../helpers/mockTexture.ts";

// CONSTANTS
const kIdleMaterials = 16;

function makeCache(
  options: Partial<ChunkMaterialCacheOptions> = {},
  groups: MaterialGroupJSON[] = [],
  normal = mockTexture()
) {
  const atlases = new BlocksetAtlases();
  const texture = readableTexture();
  registerAtlas(atlases, makeAtlasDef({ id: "flat" }), mockTexture());
  atlases.blocksets.add(makeAtlasDef());
  atlases.registerTexture("atlas", texture, normal);
  const materialGroups = new MaterialGroupList(groups);
  const cache = new ChunkMaterialCache({
    atlases,
    faceTemplates: new FaceTemplateTable(),
    materialGroups,
    ...options
  });

  return {
    cache,
    materialGroups,
    texture,
    resolve: (surface: BlockSurfaceOptions = {}, far = false, blocksetId = "atlas") => cache.resolve(
      new ChunkGeometryKey(blocksetId, new BlockSurface(surface)),
      far
    )
  };
}

function hasRelief(
  material: THREE.Material
): boolean {
  return "normalNode" in material && Boolean(material.normalNode);
}

describe("ChunkMaterialCache surfaces", () => {
  it("shares one material per surface and distance until its blockset is invalidated", () => {
    const { cache, resolve } = makeCache();

    function resolveAll(): THREE.Material[] {
      return [
        resolve(),
        resolve({ alphaMode: "blend" }),
        resolve({}, true),
        resolve({}, false, "flat")
      ];
    }

    function kept(
      previous: THREE.Material[]
    ): boolean[] {
      return resolveAll().map((material, index) => material === previous[index]);
    }

    const materials = resolveAll();
    assert.equal(new Set(materials).size, materials.length);
    assert.deepEqual(kept(materials), [true, true, true, true]);
    cache.invalidate("atlas");
    assert.deepEqual(kept(materials), [false, false, false, true]);
    const rebuilt = resolveAll();
    cache.invalidate();
    assert.deepEqual(kept(rebuilt), [false, false, false, false]);
  });

  it("draws opaque and far surfaces with depth, near blended ones without", () => {
    const { resolve } = makeCache();
    const cases: [BlockSurfaceOptions, far: boolean, transparent: boolean, side: THREE.Side][] = [
      [{}, false, false, THREE.FrontSide],
      [{ alphaMode: "blend" }, false, true, THREE.DoubleSide],
      [{ alphaMode: "blend" }, true, false, THREE.DoubleSide]
    ];
    for (const [surface, far, transparent, side] of cases) {
      const message = `${JSON.stringify(surface)}, far ${far}`;
      const material = resolve(surface, far);
      assert.equal(material.transparent, transparent, message);
      assert.equal(material.depthWrite, !transparent, message);
      assert.equal(material.side, side, message);
      assert.equal(material.shadowSide, side, message);
    }
    const opaque = resolve();
    assert.equal(opaque.alphaTest, 0);
    assert.equal(opaque.map, null);
    assert.ok("colorNode" in opaque && opaque.colorNode);
  });

  it("covers mask materials by alpha only when asked", () => {
    assert.equal(makeCache().cache.alphaToCoverage, false);
    for (const alphaToCoverage of [undefined, true]) {
      const { resolve } = makeCache({ alphaToCoverage });
      assert.deepEqual(
        (["mask", "opaque", "blend"] as const).map((alphaMode) => resolve({ alphaMode }).alphaToCoverage),
        [alphaToCoverage === true, false, false]
      );
    }
  });

  it("averages the tiles of a readable atlas unless switched off", () => {
    for (const tileAveraging of [undefined, false]) {
      const { cache, texture, resolve } = makeCache({ tileAveraging });
      resolve();
      assert.equal(cache.tileAveraging, tileAveraging ?? true);
      assert.equal(AtlasAverages.peek(texture) !== undefined, tileAveraging ?? true);
    }
  });
});

describe("ChunkMaterialCache material groups", () => {
  const gold = { materialGroup: "gold" };

  it("builds the view's material type, or a standard one with a defined group's finish", () => {
    const { resolve } = makeCache({}, [{ id: "gold", roughness: 0.2, metalness: 1 }]);
    assert.ok(resolve() instanceof THREE.MeshLambertMaterial);
    assert.ok(resolve({ materialGroup: "unknown" }) instanceof THREE.MeshLambertMaterial);
    assert.ok(makeCache({ type: "standard" }).resolve() instanceof THREE.MeshStandardMaterial);
    const material = resolve(gold);
    assert.ok(material instanceof THREE.MeshStandardMaterial);
    assert.deepEqual([material.roughness, material.metalness], [0.2, 1]);
  });

  it("hands each new material to the customizer once, after the finish", () => {
    const seen: string[] = [];
    const { resolve } = makeCache({
      customizer: (material, blocksetId) => {
        assert.ok(material instanceof THREE.MeshStandardMaterial);
        seen.push(`${blocksetId} ${material.metalness}`);
      }
    }, [{ id: "gold", metalness: 1 }]);
    resolve(gold);
    resolve(gold);
    assert.deepEqual(seen, ["atlas 1"]);
  });

  it("updates a finish in place, evicting materials only when their kind changes", () => {
    const { cache, materialGroups, resolve } = makeCache();
    const plain = resolve();
    const steps: [group: Omit<MaterialGroupJSON, "id"> | null, evicted: boolean, relief: boolean][] = [
      [{}, true, true],
      [{ metalness: 1, normalScale: 2 }, false, true],
      [{ normalScale: 0 }, true, false],
      [{ normalScale: 1 }, true, true],
      [null, true, true]
    ];
    for (const [group, evicted, relief] of steps) {
      const message = JSON.stringify(group);
      const before = resolve(gold);
      if (group === null) {
        materialGroups.remove("gold");
      }
      else {
        materialGroups.define({ id: "gold", ...group });
      }
      assert.equal(cache.refreshGroup("gold"), evicted, message);
      const after = resolve(gold);
      assert.equal(after !== before, evicted, message);
      assert.equal(hasRelief(after), relief, message);
      assert.equal(after instanceof THREE.MeshStandardMaterial, group !== null, message);
      if (after instanceof THREE.MeshStandardMaterial && relief) {
        assert.equal(after.metalness, group?.metalness ?? 0, message);
        assert.equal(after.normalScale.x, group?.normalScale ?? 1, message);
      }
    }
    assert.equal(resolve(), plain);
  });

  it("perturbs normals near the camera only, where the blockset has a normal texture", () => {
    const { resolve } = makeCache();
    assert.equal(hasRelief(resolve()), true);
    assert.equal(hasRelief(resolve({}, true)), false);
    assert.equal(hasRelief(resolve({}, false, "flat")), false);
  });
});

describe("ChunkMaterialCache release", () => {
  it("disposes the oldest released material past sixteen idle ones", () => {
    const { cache, resolve } = makeCache();
    const disposed: THREE.Material[] = [];
    const materials = Array.from({ length: kIdleMaterials + 3 }, (_, index) => {
      const material = resolve({ alphaMode: "mask", alphaCutoff: index / 100 });
      material.addEventListener("dispose", () => disposed.push(material));
      cache.retain(material);

      return material;
    });
    const [reused, shared, oldest] = materials;
    cache.release(reused);
    assert.equal(resolve({ alphaMode: "mask", alphaCutoff: 0 }), reused);
    cache.retain(reused);
    cache.retain(shared);
    for (const material of materials.slice(1)) {
      assert.deepEqual(disposed, []);
      cache.release(material);
    }
    assert.deepEqual(disposed, [oldest]);
    assert.notEqual(resolve({ alphaMode: "mask", alphaCutoff: 0.02 }), oldest);
  });
});
