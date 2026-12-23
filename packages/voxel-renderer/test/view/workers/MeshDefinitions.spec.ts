// Import Node.js Dependencies
import { it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockRegistry } from "../../../src/document/blocks/BlockRegistry.ts";
import { BlockShapeRegistry } from "../../../src/document/blocks/shape/BlockShapeRegistry.ts";
import { BlocksetAtlases } from "../../../src/view/atlases/BlocksetAtlases.ts";
import { DefinedShape } from "../../../src/view/workers/DefinedShape.ts";
import { DefinedBlocksets } from "../../../src/view/workers/DefinedBlocksets.ts";
import { captureMeshDefinitions } from "../../../src/view/workers/MeshDefinitions.ts";
import { FACES } from "../../../src/document/geometry/faceDirection.ts";
import {
  makeAtlasDef,
  registerAtlas
} from "../../helpers/atlas.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";
import { CUBE_ID } from "../../helpers/ids.ts";

it("captureMeshDefinitions keeps blocks, shapes and blocksets through a structured clone", () => {
  const atlases = new BlocksetAtlases();
  registerAtlas(atlases);
  atlases.blocksets.add(makeAtlasDef({ id: "pending" }));
  const shapeRegistry = BlockShapeRegistry.createDefault();
  const definitions = captureMeshDefinitions({
    blockRegistry: new BlockRegistry([makeBlockDef(CUBE_ID, "cube")]),
    shapeRegistry,
    atlases,
    alphaTest: 0.25
  });
  const cloned = structuredClone(definitions);
  assert.deepEqual(cloned, definitions);
  assert.equal(cloned.alphaTest, 0.25);
  assert.deepEqual(cloned.blocks.map(({ id }) => id), [CUBE_ID]);
  for (const definition of cloned.shapes) {
    const shape = shapeRegistry.get(definition.id);
    assert.ok(shape);
    const defined = new DefinedShape(definition);
    assert.deepEqual(defined.faces, shape.faces);
    assert.deepEqual(
      FACES.map((face) => defined.occludes(face)),
      FACES.map((face) => shape.occludes(face)),
      definition.id
    );
  }
  const blocksets = new DefinedBlocksets(cloned.blocksets);
  for (const id of [undefined, "atlas", "pending", "unknown"]) {
    const [expected, actual] = [atlases.resolveAtlas(id), blocksets.resolveAtlas(id)];
    assert.deepEqual(actual?.def, expected?.def, String(id));
    assert.deepEqual(
      actual?.computeTileUvRegion(1, 2),
      expected?.computeTileUvRegion(1, 2),
      String(id)
    );
  }
});
