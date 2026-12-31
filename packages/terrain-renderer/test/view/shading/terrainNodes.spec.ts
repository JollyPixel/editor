// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { TerrainView } from "#src/view/TerrainView.ts";
import { buildShader } from "../../helpers/shaderBuild.ts";

// CONSTANTS
const kMaxShaderLength = 200_000;

describe("createTerrainShading", () => {
  test("the vertex shader looks a height up from one place, so that it compiles in seconds", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));
    const view = new TerrainView(terrain);
    const [mesh] = view.root.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[];

    const { vertex, fragment } = buildShader(mesh);

    const calls = vertex.match(/(?<!fn )\bterrainHeightAt\s*\(/g) ?? [];
    assert.equal(calls.length, 1);
    assert.ok(vertex.length < kMaxShaderLength, `vertex shader has ${vertex.length} characters`);
    assert.ok(fragment.length < kMaxShaderLength, `fragment shader has ${fragment.length} characters`);
    view.dispose();
  });
});
