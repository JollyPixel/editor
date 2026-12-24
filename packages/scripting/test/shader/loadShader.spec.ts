// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  buildShader,
  ScriptImportError,
  SourceError
} from "@jolly-pixel/scripting";
import { loadShader } from "@jolly-pixel/scripting/three";

// CONSTANTS
const kName = "shaders/Water.tsl.ts";
const kInputs = `import { Color, MeshBasicNodeMaterial, Texture, type NodeMaterial } from "three/webgpu";

export const uniforms = { speed: 1, tint: new Color("#2f6fd6"), map: new Texture() };

export default function material(inputs: Record<string, unknown>): NodeMaterial {
  const material = new MeshBasicNodeMaterial();
  material.userData.inputs = inputs;

  return material;
}
`;

describe("loadShader", () => {
  test("gives each material its own uniform nodes, set from the values or the declared defaults", async() => {
    const shader = await loadShader(kInputs, kName);

    const { material } = shader.createMaterial({ speed: 3 });
    const first = material.userData.inputs;
    const second = shader.createMaterial().material.userData.inputs;

    assert.ok(material instanceof THREE.MeshBasicNodeMaterial);
    assert.deepEqual(Object.keys(shader.uniforms), ["speed", "tint", "map"]);
    assert.deepEqual([first.speed.value, second.speed.value], [3, 1]);
    assert.strictEqual(second.tint.value.getHexString(), "2f6fd6");
    assert.notStrictEqual(first.tint, second.tint);
    assert.notStrictEqual(first.tint.value, shader.uniforms.tint);
    assert.ok(first.map instanceof THREE.TextureNode);
    assert.strictEqual(first.map.value, shader.uniforms.map);
  });

  test("assigns new uniform values to a live material, leaving the others", async() => {
    const shader = await loadShader(kInputs, kName);
    const shaded = shader.createMaterial({ speed: 3 });
    const { inputs } = shaded.material.userData;
    const tint = new THREE.Color("#ff0000");

    shaded.assign({ tint, unknown: 2 });

    assert.strictEqual(inputs.speed.value, 3);
    assert.strictEqual(inputs.tint.value.getHexString(), "ff0000");
    assert.notStrictEqual(inputs.tint.value, tint);
  });

  test("marks a material animated when any of its nodes reads the frame", async() => {
    const cases: Array<[node: string, animated: boolean]> = [
      ["uv().x", false],
      ["uv().x.mul(sin(time.mul(2)))", true],
      ["deltaTime", true],
      ["frameId", true]
    ];

    for (const [node, animated] of cases) {
      const shader = await loadShader(`
        import { deltaTime, frameId, sin, time, uv } from "three/tsl";
        import { MeshBasicNodeMaterial } from "three/webgpu";

        export default () => Object.assign(new MeshBasicNodeMaterial(), { opacityNode: ${node} });
      `, kName);

      assert.strictEqual(shader.createMaterial().animated, animated, node);
    }
  });

  test("links every module a shader may import, and no other script", async() => {
    await loadShader(`
      import * as three from "three";
      import * as tsl from "three/tsl";
      import { MeshBasicNodeMaterial } from "three/webgpu";

      export default () => new MeshBasicNodeMaterial();
    `, kName);
    await assert.rejects(buildShader("import \"./noise.ts\";"), ScriptImportError);
  });

  test("refuses a module it cannot turn into a node material, at the faulty line", async() => {
    const cases: Array<[source: string, message: RegExp, line: number | null]> = [
      ["const speed: number = ;\n", /Expression expected.*\(1:23\)$/s, 1],
      [
        "import { pass } from \"three/addons/tsl/display/PassNode.js\";\nexport default () => pass;\n",
        /^"three\/addons\/.+" cannot be imported: allowed imports are "three", "three\/webgpu"/,
        null
      ],
      ["\nthrow new Error(\"boom\");\n", /^boom/, 2],
      ["export const material = 1;\n", /must export a default function/, null],
      ["export const uniforms = [1];\nexport default () => null;\n", /must be an object/, null],
      [
        "export const uniforms = { speed: \"fast\" };\nexport default () => null;\n",
        /Uniform "speed" must be a number, Color, Vector2, Vector3, Vector4 or Texture/,
        null
      ],
      [
        "import { MeshBasicMaterial } from \"three/webgpu\";\n" +
        "export default () => new MeshBasicMaterial();\n",
        /must return a node material/,
        null
      ],
      [
        "import { color } from \"three/tsl\";\n\nexport default () => color(\"#fff\").missing();\n",
        /missing is not a function/,
        3
      ]
    ];

    for (const [source, message, line] of cases) {
      await assert.rejects(
        loadShader(source, kName),
        (error) => error instanceof SourceError &&
          message.test(error.message) &&
          (error.position?.line ?? null) === line,
        source
      );
    }
  });
});
