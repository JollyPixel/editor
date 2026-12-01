# Performance

Goal: 60 FPS without dropped frames in Noise World at 1024 × 1024, on the
integrated Intel GPU of the development laptop, with a 1925 × 1105 canvas.

Measure every change with the [frame benchmark](./BENCHMARK.md#frame-benchmark)
on the orbit flight. A still camera looks fine while turning the view drops
frames, so never judge a change from the start view.

Before blaming the renderer for a slow example, rebuild what the examples load
from `dist/`: `pnpm --filter "@jolly-pixel/voxel.renderer^..." run build`.
Stale engine and loop builds once dropped Noise World from 70 to 21 FPS.

## Where it stands

Measured on 2026-12-01 against the same commit without the changes below,
median of 4 runs:

| | Before | After |
|---|---:|---|
| GPU frame p50 | 12.5 ms | 9.2 ms |
| GPU frame p90 | 20.5 ms | 10.4 ms |
| Frame interval p95, vsync off | 32.3 ms | 15.6 ms |
| With vsync | 54.4 FPS, 10.4% frames at 33 ms | 60.0 FPS, no dropped frame |

What changed:

- `backend.three` renders every camera and `"draw"` overlay into one frame
  target and copies it to the canvas once. Three.js used to copy its
  framebuffer to the canvas after each screen render, three to four times a
  frame, through a 4× multisampled buffer. About 1.6 ms.
- The Noise World sun shadow follows the camera position instead of a point
  ahead of it, snaps to 32 units, ignores chunk changes outside its box and
  coalesces them to 4 redraws per second, on a 2048 map. Redraws fell from
  19% of frames to 2%.
- Chunk meshes keep a static matrix instead of recomputing it every frame.
- Distant tile averaging skips its summed-area taps for magnified texels and
  reads the table with hardware bilinear filtering when the device supports
  `float32-filterable`: 1.8 ms down to 0.65 ms.

The GPU frame now splits into the scene pass (6.0 ms, 210 draws, about 700k
triangles), TRAA (1.8 ms) and the canvas copy (0.8 ms). A shadow redraw costs
7.4 ms for 500 draws on the frames that need one, and is what remains in
the p99.

The scene pass is bound by vertex work: shrinking the canvas to 58% of its
pixels only saves 18% of it. Every face runs 4 vertex invocations with about
10 texture fetches each. The steps below cut the number of faces sent to the
GPU before making any of them cheaper.

## 4. Skip faces that cannot be seen

`PulledFaceBuffer` stores a chunk's faces in meshing order. Sorting them into
six ranges by normal lets a draw skip the directions that face away from the
camera: a chunk entirely on the +X side of the camera shows no +X face. The
shadow pass gains more, because the sun direction is fixed and half of the
side faces plus every bottom face face away from it.

- Main pass: 25 to 40% fewer vertex invocations, estimated from the face mix
  of a heightmap terrain.
- Shadow pass: 30 to 45% fewer, which shortens the 7.4 ms redraw spike.
- The visible directions of a chunk are rarely contiguous in one buffer. Either
  draw up to 3 ranges per chunk with a face offset uniform, or move straight to
  indirect draws (step 7).
- Breaking: the face record layout and `PulledChunkGeometry` change.

## 5. Coarser meshes for distant chunks

With an 8-chunk view distance, the ring between 4 and 8 chunks covers three
quarters of the visible ground, and its faces span a few pixels each. A
half-resolution mesh past a configurable distance divides those faces by
about 4.

- Mesh each far chunk with one voxel per 2 × 2 × 2 cells in the workers, on
  top of the existing far-tile averaging.
- Hide the cracks at the boundary between resolutions with skirts.
- Colliders, raycasts and the inspector keep the full-resolution data.
- Breaking: a new `range` option, and far chunks no longer show single-voxel
  detail.

## 6. Transparency in one pass

Noise World draws no blended block, but the voxel-map editor does, and there
`VoxelTransparencyPassNode` costs more than its blocks justify:

- every frame with blended blocks calls `renderer.render(scene, camera)` 2 or 3
  more times (split opaque texels, accumulation, coverage), so three.js walks,
  culls and sorts every chunk mesh again;
- it rewrites the blend state of each transparent material per draw, which
  changes the material cache key and forces render-object updates.

Three.js 0.187 sets blend modes per MRT attachment (`MRTNode.setBlendMode`).
Draw accumulation and coverage in one pass, from a list that holds only the
blended chunk meshes, with one prebuilt material per blend state.

- Expected: transparency cost proportional to the blended faces instead of
  the whole scene.
- Breaking: `VoxelTransparencyPassNode` options and the split-alpha phases.
- Add a blended water option to Noise World first, so the frame benchmark can
  measure it.

## 7. GPU-driven chunks

The last structural step for large views. Today each chunk is a three.js mesh:
the CPU spends about a quarter of a frame on per-object work
(`renderObject`, matrix updates, frustum tests), and the GPU switches
pipeline 256 times for 415 draws.

- Keep every chunk's faces in one storage buffer with a per-chunk record.
- A compute pass culls chunks against the frustum and face ranges against the
  camera, then writes indirect draw arguments (`geometry.setIndirect` exists in
  three.js 0.187). Occlusion culling against the previous depth can follow.
- The terrain becomes a few draws per pass, for the main view and the shadow
  map alike.
- Breaking: `ChunkMeshStore` and `PulledChunkMesh` objects disappear from the
  scene graph. Raycasts, colliders and the inspector wireframe already rebuild
  geometry on the CPU, so they keep working from the chunk data.

Do this only if steps 4 and 5 leave too little headroom at the target
resolution.
