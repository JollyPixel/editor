// Import Third-party Dependencies
import {
  type Systems
} from "@jolly-pixel/ecs";
import {
  TEXTURE_ASSET,
  describeShaderUniform,
  shaderFields,
  shaderTextureSlot,
  type Shader,
  type ShaderUniformValue
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import {
  FormRows,
  type AssetRow,
  type FieldRow,
  type FormRow
} from "./FormRows.ts";

export interface ShaderUniformData {
  uniforms: Systems.JSONObject;
}

// CONSTANTS
const kStep = 0.01;
const kRows = new FormRows<ShaderUniformData>();
const kVectorSizes = {
  vector2: 2,
  vector3: 3,
  vector4: 4
} as const;

export function shaderUniformRows(
  shader: Shader | null
): FormRow<ShaderUniformData>[] {
  return Object.entries(shader?.uniforms ?? {}).map(
    ([name, value]) => uniformRow(name, value)
  );
}

export function shaderInputRows(
  shader: Pick<Shader, "uniforms">
): FormRow<ShaderUniformData>[] {
  const { uniforms } = shader;
  const free = new Map(Object.entries(uniforms));
  const bindings = shaderFields(shader).map(({ texture, u, v }) => {
    const names = [texture, u, v];
    names.forEach((name) => free.delete(name));

    return kRows.binding(
      texture,
      `${texture} source`,
      names.map((name) => uniformRow(name, uniforms[name]))
    );
  });

  return [
    ...bindings,
    ...Array.from(free, ([name, value]) => uniformRow(name, value))
  ];
}

function uniformRow(
  name: string,
  value: ShaderUniformValue
): FieldRow<ShaderUniformData> | AssetRow {
  const uniform = describeShaderUniform(value);
  if (uniform.kind === "texture") {
    return kRows.asset(shaderTextureSlot(name), name, TEXTURE_ASSET);
  }

  const path = ["uniforms", name] as const;
  const fallback = uniform.json;
  switch (uniform.kind) {
    case "number":
      return {
        ...kRows.number(path, name, { step: kStep }),
        fallback
      };
    case "color":
      return {
        ...kRows.color(path, name),
        fallback
      };
    default:
      return {
        ...kRows.vector(path, name, { step: kStep }),
        size: kVectorSizes[uniform.kind],
        fallback
      };
  }
}
