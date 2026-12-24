// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  contributedComponents,
  type AssetLoaderDefinition,
  type ComponentPackage,
  type PhysicsCheck
} from "../../src/systems/contributions/ComponentPackage.ts";
import { createComponentFile } from "../helpers/scene/sceneFile.ts";

// CONSTANTS
const kVoxelLoader: AssetLoaderDefinition = {
  type: new AssetType("voxelmap"),
  create: () => {
    throw new Error("not loaded in this test");
  }
};

function createPackage(
  types: string[],
  options: { loaders?: AssetLoaderDefinition[]; usesPhysics?: Record<string, PhysicsCheck>; } = {}
): ComponentPackage {
  return {
    definitions: types.map((type) => {
      return {
        type,
        parse: (data) => data,
        create: () => null
      };
    }),
    ...options
  };
}

describe("contributedComponents", () => {
  test("registers every package's definitions, loaders and physics checks", () => {
    const { components, loaders, usesPhysics } = contributedComponents([
      ["scene", createPackage(["RigidBody", "Camera"], {
        usesPhysics: { RigidBody: () => true }
      })],
      ["voxel-map", createPackage(["VoxelMap"], {
        loaders: [kVoxelLoader],
        usesPhysics: { VoxelMap: (data) => data.collision === true }
      })]
    ]);
    for (const type of ["RigidBody", "Camera", "VoxelMap"]) {
      assert.equal(components.find(type)?.type, type);
    }
    assert.deepEqual(loaders, [kVoxelLoader]);
    assert.deepEqual(
      [
        createComponentFile("body", "RigidBody"),
        createComponentFile("solid", "VoxelMap", { collision: true }),
        createComponentFile("ghost", "VoxelMap", { collision: false }),
        createComponentFile("camera", "Camera")
      ].map(usesPhysics),
      [true, true, false, false]
    );
  });

  test("refuses a type or kind declared twice, and a physics check for another package's type", () => {
    const refused: [first: ComponentPackage, second: ComponentPackage, message: string][] = [
      [
        createPackage(["Camera"]),
        createPackage(["Camera"]),
        "Component type \"Camera\" is declared by both \"first\" and \"second\"."
      ],
      [
        createPackage([], { loaders: [kVoxelLoader] }),
        createPackage([], { loaders: [kVoxelLoader] }),
        "Asset kind \"voxelmap\" is declared by both \"first\" and \"second\"."
      ],
      [
        createPackage(["VoxelMap"]),
        createPackage([], { usesPhysics: { VoxelMap: () => true } }),
        "\"second\" checks physics for component type \"VoxelMap\", which it does not declare."
      ]
    ];
    for (const [first, second, message] of refused) {
      assert.throws(
        () => contributedComponents([["first", first], ["second", second]]),
        { name: "TypeError", message }
      );
    }
  });
});
