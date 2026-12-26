// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  AssetCatalog,
  AssetRecord
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  ModelAssetLoader,
  parseModel,
  type Model
} from "../../src/assets/index.ts";
import { dataFiles } from "../helpers/dataFiles.ts";

// CONSTANTS
const kPixelPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAA" +
  "AAYAAjCB0C8AAAAASUVORK5CYII=";
const kTriangleObj = "v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n";
const kTexturedObj = "v 0 0 0\nv 1 0 0\nv 0 1 0\n" +
  "vt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3\n";
const kRedTriangleObj = `mtllib paint.mtl\nusemtl red\n${kTriangleObj}`;
const kPaintedFbx = `; FBX 7.4.0 project file
FBXHeaderExtension:  {
	FBXVersion: 7400
}
Objects:  {
	Geometry: 1, "Geometry::triangle", "Mesh" {
		Vertices: *9 {
			a: 0,0,0,1,0,0,0,1,0
		}
		PolygonVertexIndex: *3 {
			a: 0,1,-3
		}
	}
	Model: 2, "Model::triangle", "Mesh" {
		Version: 232
	}
	Material: 3, "Material::paint", "" {
		ShadingModel: "phong"
	}
	Video: 4, "Video::paint", "Clip" {
		RelativeFilename: "paint.png"
	}
	Texture: 5, "Texture::paint", "" {
		FileName: "paint.png"
		RelativeFilename: "paint.png"
	}
}
Connections:  {
	C: "OO",2,0
	C: "OO",1,2
	C: "OO",3,2
	C: "OP",5,3, "DiffuseColor"
	C: "OO",4,5
}
`;
const kMeshoptTriangle = "oAAAATwAAAD//wE8AAAAfn0AAAEMAAAA/wEMAAAAfg" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
const kTriangle = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const kTriangleGltf = {
  asset: { version: "2.0" },
  accessors: [
    { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }
  ],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  nodes: [{ name: "triangle", mesh: 0 }],
  scenes: [{ nodes: [0] }],
  scene: 0
};
const kMeshoptGltf = {
  ...kTriangleGltf,
  extensionsUsed: ["EXT_meshopt_compression"],
  extensionsRequired: ["EXT_meshopt_compression"],
  buffers: [
    { uri: "triangle.bin", byteLength: 67 },
    { byteLength: 36, extensions: { EXT_meshopt_compression: { fallback: true } } }
  ],
  bufferViews: [
    {
      buffer: 1,
      byteLength: 36,
      byteStride: 12,
      extensions: {
        EXT_meshopt_compression: {
          buffer: 0,
          byteLength: 67,
          byteStride: 12,
          count: 3,
          mode: "ATTRIBUTES"
        }
      }
    }
  ]
};

function spinningTriangleGlb(): Uint8Array {
  const times = [0, 1];
  const rotations = [0, 0, 0, 1, 0, Math.SQRT1_2, 0, Math.SQRT1_2];
  const bin = new Uint8Array(new Float32Array([...kTriangle, ...times, ...rotations]).buffer);
  const text = JSON.stringify({
    ...kTriangleGltf,
    buffers: [{ byteLength: 76 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 8 },
      { buffer: 0, byteOffset: 44, byteLength: 32 }
    ],
    accessors: [
      ...kTriangleGltf.accessors,
      { bufferView: 1, componentType: 5126, count: 2, type: "SCALAR", min: [0], max: [1] },
      { bufferView: 2, componentType: 5126, count: 2, type: "VEC4" }
    ],
    animations: [
      {
        name: "spin",
        channels: [{ sampler: 0, target: { node: 0, path: "rotation" } }],
        samplers: [{ input: 1, output: 2 }]
      }
    ]
  });
  const json = new TextEncoder().encode(text.padEnd(Math.ceil(text.length / 4) * 4));
  function words(
    ...values: number[]
  ): Uint8Array {
    return new Uint8Array(new Uint32Array(values).buffer);
  }

  return Uint8Array.from([
    ...words(0x46546C67, 2, 28 + json.length + bin.length),
    ...words(json.length, 0x4E4F534A),
    ...json,
    ...words(bin.length, 0x004E4942),
    ...bin
  ]);
}

function findMesh(
  model: Model
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial> {
  const mesh = model.object.getObjectByProperty("type", "Mesh");
  assert.ok(mesh instanceof THREE.Mesh);

  return mesh;
}

function positions(
  model: Model
): number[] {
  return Array.from(findMesh(model).geometry.getAttribute("position").array);
}

function loadModel(
  path: string,
  files: Record<string, string>
): Promise<Model> {
  const records = Object.keys(files).map(
    (file) => new AssetRecord({ id: file, kind: "binary", path: file })
  );

  return new ModelAssetLoader(dataFiles(files)).load(
    new AssetRecord({ id: "model", kind: "model", path }),
    {
      assets: {
        catalog: new AssetCatalog(records),
        load: () => Promise.reject(new Error("No dependency to load."))
      }
    }
  );
}

describe("ModelAssetLoader", () => {
  test("decodes a Meshopt-compressed glTF", async() => {
    const model = await loadModel("models/triangle.gltf", {
      "models/triangle.gltf": JSON.stringify(kMeshoptGltf),
      "models/triangle.bin": atob(kMeshoptTriangle)
    });

    assert.deepEqual(positions(model), kTriangle);
  });

  test("paints an .obj file with the image of the same name beside it", async() => {
    const { material } = findMesh(await loadModel("models/sphere.obj", {
      "models/sphere.obj": kTexturedObj,
      "models/sphere.png": atob(kPixelPng)
    }));

    assert.ok(material instanceof THREE.MeshPhongMaterial);
    assert.ok(material.map?.image);
    assert.equal(material.map.colorSpace, THREE.SRGBColorSpace);
    assert.equal(material.map.magFilter, THREE.NearestFilter);
  });

  test("names the model that fails to load", async() => {
    await assert.rejects(
      loadModel("models/a.blend", { "models/a.blend": "" }),
      {
        message: "Failed to load model: models/a.blend",
        cause: new Error("Unsupported model type: .blend")
      }
    );
  });
});

describe("parseModel", () => {
  test("reads the meshes and animation clips of a .glb file", async() => {
    const model = await parseModel(spinningTriangleGlb(), "triangle.glb");

    assert.ok(model.object.getObjectByName("triangle") instanceof THREE.Mesh);
    assert.deepEqual(positions(model), kTriangle);
    assert.deepEqual(model.animations.map(({ name, duration }) => [name, duration]), [["spin", 1]]);
  });

  test("reads an .obj file without materials and names it after the file", async() => {
    const model = await parseModel(new TextEncoder().encode(kTriangleObj), "models/triangle.obj");

    assert.deepEqual(positions(model), kTriangle);
    assert.equal(model.object.name, "triangle");
    assert.deepEqual(model.animations, []);
  });

  test("reads an .fbx file, lit and with pixelated textures", async() => {
    const model = await parseModel(
      new TextEncoder().encode(kPaintedFbx),
      "models/triangle.fbx",
      { resourcePath: "models/", manager: dataFiles({ "models/paint.png": atob(kPixelPng) }) }
    );
    const { castShadow, receiveShadow, material } = findMesh(model);

    assert.equal(model.object.name, "triangle");
    assert.deepEqual(positions(model), kTriangle);
    assert.deepEqual([castShadow, receiveShadow], [true, true]);
    assert.equal(material.map?.magFilter, THREE.NearestFilter);
    assert.deepEqual(model.animations, []);
  });

  test("merges several mtllib libraries, their textures pixelated", async() => {
    const { material } = findMesh(await parseModel(
      new TextEncoder().encode(`mtllib other.mtl\n${kRedTriangleObj}`),
      "triangle.obj",
      {
        resourcePath: "models/",
        manager: dataFiles({
          "models/other.mtl": "newmtl blue\nKd 0 0 1\n",
          "models/paint.mtl": "newmtl red\nKd 1 0 0\nmap_Kd paint.png\n",
          "models/paint.png": atob(kPixelPng)
        })
      }
    ));

    assert.equal(material.name, "red");
    assert.equal(material.map?.magFilter, THREE.NearestFilter);
  });

  test("colors an .obj file with its mtllib libraries, before its texture", async() => {
    const library = { "models/paint.mtl": "newmtl red\nKd 1 0 0\n" };
    for (const [files, texture, color] of [
      [library, undefined, [1, 0, 0]],
      [library, "triangle.png", [1, 0, 0]],
      [{}, undefined, [1, 1, 1]]
    ] as const) {
      const { material } = findMesh(await parseModel(
        new TextEncoder().encode(kRedTriangleObj),
        "triangle.obj",
        { resourcePath: "models/", manager: dataFiles(files), texture }
      ));

      assert.ok(material instanceof THREE.MeshPhongMaterial);
      assert.deepEqual(material.color.toArray(), color);
      assert.equal(material.map, null);
    }
  });
});
