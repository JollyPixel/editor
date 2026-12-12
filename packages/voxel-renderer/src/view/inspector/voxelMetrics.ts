// Import Internal Dependencies
import type { VoxelMeshInspector } from "./VoxelInspector.ts";
import type { VoxelMetric } from "./VoxelMetric.ts";

// CONSTANTS
const kGroup = "Voxel";

export function voxelMetrics(
  inspector: VoxelMeshInspector
): readonly VoxelMetric[] {
  function stats() {
    return inspector.stats;
  }

  return [
    count("chunks", "Chunks", () => stats().chunks),
    count("meshes", "Meshes", () => stats().meshes),
    count("voxels", "Voxels", () => stats().voxels),
    count("faces", "Faces", () => stats().faces),
    count("meshTriangles", "Mesh tris", () => stats().triangles),
    {
      id: "culledFaces",
      label: "Culled",
      unit: "percent",
      better: "higher",
      group: kGroup,
      tile: false,
      sample: () => {
        const { faces, culledFaces } = stats();

        return share(culledFaces, faces + culledFaces);
      }
    },
    {
      id: "facesPerVoxel",
      label: "Faces/voxel",
      unit: "decimal",
      better: "lower",
      group: kGroup,
      tile: false,
      sample: () => stats().facesPerSolidVoxel
    },
    {
      id: "meshMemory",
      label: "Mesh memory",
      unit: "bytes",
      better: "lower",
      group: kGroup,
      tile: false,
      sample: () => stats().bytes
    },
    {
      id: "buildTimeMs",
      label: "Build time",
      unit: "ms",
      better: "lower",
      group: kGroup,
      tile: false,
      sample: () => stats().buildTimeMs
    }
  ];
}

function count(
  id: string,
  label: string,
  sample: () => number
): VoxelMetric {
  return {
    id,
    label,
    unit: "count",
    group: kGroup,
    tile: false,
    sample
  };
}

function share(
  part: number,
  total: number
): number {
  return total === 0 ? 0 : (part / total) * 100;
}
