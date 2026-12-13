// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import type {
  MeshAssets,
  MeshData,
  MeshGeometryKind,
  MeshSettings
} from "@jolly-pixel/backend.three";
import {
  FormRows,
  shaderUniformRows,
  type FormRow,
  type SceneComponentKind
} from "@jolly-pixel/editor.host/scene";
import { MESH_DEFINITION } from "@jolly-pixel/asset.scene/runtime";

// Import Internal Dependencies
import {
  SEGMENT_RANGE,
  SHADOW_ROWS,
  SIZE_RANGE,
  SURFACE_ROWS,
  choiceOptions
} from "./rows.ts";

// CONSTANTS
const kGeometryLabels: Readonly<Record<MeshGeometryKind, string>> = {
  box: "Box",
  sphere: "Sphere",
  plane: "Plane",
  cylinder: "Cylinder",
  cone: "Cone",
  torus: "Torus",
  capsule: "Capsule"
};
const kGeometryKinds = choiceOptions(kGeometryLabels);
const kMesh = new FormRows<MeshSettings>();

const kGeometryRows: Readonly<
  Record<MeshGeometryKind, readonly FormRow<MeshSettings>[]>
> = {
  box: [
    kMesh.number(["geometry", "width"], "Width", SIZE_RANGE),
    kMesh.number(["geometry", "height"], "Height", SIZE_RANGE),
    kMesh.number(["geometry", "depth"], "Depth", SIZE_RANGE),
    kMesh.number(["geometry", "widthSegments"], "Width segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "depthSegments"], "Depth segments", SEGMENT_RANGE)
  ],
  sphere: [
    kMesh.number(["geometry", "radius"], "Radius", SIZE_RANGE),
    kMesh.number(["geometry", "widthSegments"], "Width segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE)
  ],
  plane: [
    kMesh.number(["geometry", "width"], "Width", SIZE_RANGE),
    kMesh.number(["geometry", "height"], "Height", SIZE_RANGE),
    kMesh.number(["geometry", "widthSegments"], "Width segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE)
  ],
  cylinder: [
    kMesh.number(["geometry", "radiusTop"], "Top radius", SIZE_RANGE),
    kMesh.number(["geometry", "radiusBottom"], "Bottom radius", SIZE_RANGE),
    kMesh.number(["geometry", "height"], "Height", SIZE_RANGE),
    kMesh.number(["geometry", "radialSegments"], "Radial segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE),
    kMesh.boolean(["geometry", "openEnded"], "Open ended")
  ],
  cone: [
    kMesh.number(["geometry", "radius"], "Radius", SIZE_RANGE),
    kMesh.number(["geometry", "height"], "Height", SIZE_RANGE),
    kMesh.number(["geometry", "radialSegments"], "Radial segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE),
    kMesh.boolean(["geometry", "openEnded"], "Open ended")
  ],
  torus: [
    kMesh.number(["geometry", "radius"], "Radius", SIZE_RANGE),
    kMesh.number(["geometry", "tube"], "Tube", SIZE_RANGE),
    kMesh.number(["geometry", "radialSegments"], "Radial segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "tubularSegments"], "Tubular segments", SEGMENT_RANGE)
  ],
  capsule: [
    kMesh.number(["geometry", "radius"], "Radius", SIZE_RANGE),
    kMesh.number(["geometry", "height"], "Height", SIZE_RANGE),
    kMesh.number(["geometry", "capSegments"], "Cap segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "radialSegments"], "Radial segments", SEGMENT_RANGE),
    kMesh.number(["geometry", "heightSegments"], "Height segments", SEGMENT_RANGE)
  ]
};
const kGeometryKindRow: FormRow<MeshSettings> = {
  ...kMesh.choice(["geometry", "kind"], "Geometry", kGeometryKinds),
  resets: true
};

export const MESH_KIND: SceneComponentKind<MeshData, MeshAssets> = {
  definition: MESH_DEFINITION,
  label: "Mesh",
  category: "3d",
  initialData: {
    castShadow: true,
    receiveShadow: true
  },
  icon: "actor-mesh",
  optionalAssets: ["shader"],
  form(
    data: MeshData,
    assets: Systems.ComponentAssets<MeshAssets>
  ): FormRow<MeshData>[] {
    const shader = assets.resolve("shader");
    if (shader !== null) {
      return [
        kGeometryKindRow,
        ...kGeometryRows[data.geometry.kind],
        ...SHADOW_ROWS,
        ...shaderUniformRows(shader)
      ];
    }

    return [
      kGeometryKindRow,
      kMesh.color(["material", "color"], "Color"),
      ...kGeometryRows[data.geometry.kind],
      ...SURFACE_ROWS
    ];
  },
  describe: (data) => {
    return { label: `${kGeometryLabels[data.geometry.kind]} mesh` };
  }
};
