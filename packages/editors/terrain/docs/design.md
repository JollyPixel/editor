# Design

The V1 decisions and the data they produce. How edits travel between users is
in [collaboration](./collaboration.md); how brushes write is in
[brush](./brush.md); how the surface is shaded is in [texture](./texture.md).

## Decisions

| Topic | Decision |
|---|---|
| Scale | Large streamed worlds, 10 km² and more. Chunks are created on demand; there is no predetermined vertex map. |
| Surface | 2.5D heightfield with a hole mask. Cave interiors are separate assets. |
| Grid | Regular square grid, alternating diagonals. |
| Detail | Resolution tiers per chunk: ×1, ×2 or ×4. |
| Far LoD | CDLOD quadtree, an always-resident overview map, and points of interest. |
| Splat | Index and weight maps over texture arrays. |
| Techniques | Triplanar on every steep slope; per-material flags: stochastic tiling, height blending. |
| Cliffs | One cliff material per terrain replaces the paint past a slope angle. |
| Rooms | One room per terrain asset. Commands are keyed by chunk. |
| Streaming | Asset parts in the asset server, loaded by interest. |

## Terrains in a scene

A scene shows a terrain through the `Terrain` component. The actor's origin is
the corner of chunk `(0, 0)`, and the actor can move, turn and scale. Casting
shadows, receiving shadows and collision are all off by default.

- A game downloads the terrain as one file, with every chunk, and follows the
  camera only to pick the level of detail.
- The scene editor opens the terrain's room read-only and loads chunks around
  the camera. Peers' edits show at each commit, not during a stroke. Actors
  that show the same terrain share its loaded chunks, which follow the camera
  through the first actor. A click picks only loaded chunks.
- With collision on, a playing game keeps static ground under the chunks next
  to the camera, two chunks out. A body further away falls through. The ground
  has the terrain's holes, and stays where the actor was when the scene loaded.

## World and chunks

The world is a sparse grid of chunks, 64 m on a side. Chunk `(x, z)` covers
`[x × 64, (x + 1) × 64)` on X and the same on Z. A chunk exists only once
someone adds it with the Chunks tool, next to an existing one; see
[Chunks tool](./brush.md#chunks-tool). Brushes never create chunks. Removing a
chunk deletes its data. A new terrain starts with
one flat chunk at `(0, 0)`, and removing the last chunk is refused.

Chunk coordinates lie in `[-128, 127]` on each axis, 16 km per side, so the
view's 256×256 lookup texture never gives two chunks the same slot. A terrain
holds at most 4096 chunks (`MAX_TERRAIN_CHUNKS`), about 17 km², while the
server keeps every part in memory: 64 MB of heights at ×1, and a join
snapshot of about 200 KB.

Each sample belongs to exactly one chunk: chunk `(x, z)` owns the samples in
`[x × 64, (x + 1) × 64)` on X and Z, and the row and column at `(x + 1) × 64`
belong to its neighbours. No sample is stored twice, so an edit on an edge
writes it once. A new chunk starts with its edge samples copied from the
chunks next to it, so adding one never opens a cliff.

Heights are clamped to `[-4096, 4096]` m.

## Grid

Heights are a regular grid with `2^n × 2^n` samples per chunk. At the base
spacing of 1 m that is 64×64, or 4×4 tiles of 16×16.

Each quad is split into two triangles, and the diagonal alternates from one
quad to the next in a diamond pattern:

```
+---+---+---+---+
| \ | / | \ | / |
+---+---+---+---+
| / | \ | / | \ |
+---+---+---+---+
```

This is the 4-8 pattern most engines use. It removes the directional bias a
fixed diagonal gives to ridges and valleys, and it is the pattern longest-edge
bisection produces, so [tessellation](#future-tessellation) can continue it.
LoD level `k + 1` keeps every second sample of level `k` and the same pattern,
so levels nest exactly.

Normals come from the height texture, by finite differences per pixel, not
from the triangles. Lighting is the same whatever the split.

The trade-off: vertices come in two classes, linked to 4 or to 8 neighbours.
Raising a single sample gives a slightly different silhouette depending on
which class it belongs to. A brush with a falloff moves many samples, so the
difference does not show in practice.

Other triangulations were compared:

| Triangulation | Rejected because |
|---|---|
| Fixed diagonal | Ridges look sharp along one diagonal and jagged along the other. |
| Centre vertex per quad, as in WoW | About twice the data; centre samples do not halve into LoD levels. |
| Diagonal chosen per quad from the heights | Not engine-standard, and does not continue into bisection tessellation. |

The split rule lives in one function, `quadDiagonal(x, z)`: quad `(x, z)`
takes the `main` diagonal, from `(x, z)` to `(x + 1, z + 1)`, when `x + z` is
even, and the `anti` diagonal otherwise. The node meshes,
the brush ray cast, height queries, and later colliders and exports all call
it, so what is drawn, aimed at and walked on agree, and the rule can change in
one place.

## Resolution tiers

WebGPU has no tessellation stage, so extra detail is stored, not generated. A
chunk can be refined to ×2 (128², 0.5 m) or ×4 (256², 0.25 m). Brushes then
edit the finer grid, and the quadtree has extra levels over that chunk.

Refining a chunk does not move the surface. It doubles the grid once or
twice: a new sample on an edge takes the mean of the edge's two ends, and one
at a quad's centre the mean of the ends of that quad's diagonal, so the new
samples lie on the triangles drawn before. Samples past the far edge come
from the neighbours' heights. Coarsening keeps every second or fourth sample
and loses the detail in between. The edge shared with a coarser neighbour has to match it, which is
done with morphing, not by changing the data: on a chunk's west and south
edges, where the neighbour across has a coarser tier, the vertex shader reads
the edge along the neighbour's grid, interpolating between its samples, so
the finer side draws the same straight segments as the coarser one. The east
and north edges belong to the neighbour, whose samples a finer node reads
the same way.

A tier is set from the Detail mode of the [Chunks tool](./brush.md#chunks-tool).
The command carries the heights and holes it replaced, so undoing a
coarsening brings the detail back exactly. A ×4 chunk puts 256 KB of heights
in that undo step.

The view keeps one height array and one hole array per tier, each with its own
pool of layers, and the lookup texture also gives each chunk's tier. Memory
follows the tiers in use: an unrefined terrain allocates nothing for ×2 and
×4, whose arrays start with four layers and double as chunks are refined. The
splat array keeps one layer per loaded chunk whatever its tier.

## LoD

The view picks levels by distance alone, in rings around the camera, and
morphs each node into its parent's surface before the parent takes over:

- The world is split into regions of 16×16 chunks, 1024 m on a side and
  aligned to the chunk grid. Each region that holds a chunk has its own
  quadtree, which picks nodes by distance to the camera.
- A leaf node covers 32 m, a quarter of a chunk, and the root covers the
  region: six levels from 32 m to 1024 m. A ×2 chunk adds one level under its
  leaves, a ×4 chunk two.
- Leaves are drawn within `leafRange` (80 m) of the camera, and each coarser
  level reaches `rangeRatio` (2, up to 4) times farther. A node is refined
  when its children's range reaches its bounds, which span the heights of the
  chunks under it and the highest point of the chunks around them. Where only
  some children are in range, the other quarters are drawn at the node's own
  level. A node never splits past 0.75 of its parent's split distance. The
  shape of the ground plays no part, so every ring has one level and a spike
  is as detailed as the flat ground at its distance.
- Coarse levels sample the terrain: each vertex takes the height at its own
  grid point, so every level lies on the same ground as the leaves and as the
  overview, and a loaded chunk meets an unloaded one without a step. A spike
  thinner than a level's grid flattens at that level and rises as the camera
  comes closer.
- The view selects again only when the camera moves or turns, or the terrain
  or the ranges change; a still camera costs no selection and no upload.
- Over the last 30% of a node's range, measured from the camera to each
  vertex, the vertex slides onto the surface of the next coarser level and
  reaches it where that level takes over. A vertex between two points of the
  coarser grid moves to their average, along the coarse edge or the coarse
  quad's diagonal, so a level change replaces a mesh by an identical one. The
  nodes on either side of an edge or corner of one level morph it by the same
  distance, the nearer of theirs; seam vertices stay on the seam's level. A
  node at the root level, held at a point of interest's minimum level or drawn
  past its range never morphs.
- A node that takes over from a node of another level still fades in over
  0.45 s through a screen-space dither while the node it replaces fades out
  through the complementary pixels, which hides the changes morphing does not
  cover, such as a camera jump. A node that comes into view without replacing
  one, as the camera turns, appears at once.
- The editor's LoD overlay holds one slider, the leaf distance, saved in the
  browser.
- Every node draws the same 33×33 grid mesh, 32 quads, so a leaf draws at full
  1 m detail. The vertex shader reads the heights from the chunk's height
  texture. The levels under the leaves of a refined chunk, 16 m and 8 m
  nodes, are drawn within 40 m and 20 m.
- Node and quarter-node corners fall on even grid lines, so one mesh per
  resolution serves every node: 32 quads for a node, 16 for a quarter. The
  quad diagonals alternate, so no fine triangle crosses a coarse one's
  diagonal and an edge drawn at a coarser level lies on that level's surface.
- Seams close the edges where two levels meet; there are no skirts. Both sides draw such an edge at one shared level of detail, the
  coarser of theirs, and each vertex on it lies on that level's surface, so
  the two meshes coincide. Corners take the highest level of the seams that
  meet there, or the seam of a larger neighbour whose edge they sit on.
- The vertex shader looks heights up from one place. A vertex lists its sample
  points, 5 for its height and mesh normal, 2 more to morph or 4 more on a
  seam, and one loop reads them all. Each call to the height lookup costs
  compile time, even as a shared function, because it spans chunks, tiers and
  the overview: with a call per point the pipeline took over a minute to
  compile, and closing the tab froze the browser meanwhile.
- A node can cover ground with no chunk; its fragments there are discarded.
  Chunk borders fall on vertex lines at every level, so no triangle straddles
  one.

### Debug overlays

`TerrainView.overlay` switches the surface between `none`, `chunks`, which
draws a one-pixel line on every chunk border, `lod`, which adds a tint per
LoD level, `slope`, described below, `splat`, described in
[texture](./texture.md#overlays), and `holes`, which draws hole cells instead
of discarding them; `revealHoles` does the same over any other mode, and
`revealChunks` draws the chunk borders over any other mode. Uniforms
select the mode, so switching does not recompile the shader.

`TerrainView.wireframe`, off by default, draws the edges of the triangles the
GPU draws, over the surface and over any overlay mode. The surface shader
interpolates each vertex's grid coordinate in its node mesh: inside a
triangle it reaches a whole number, or the quad's diagonal, only on the
triangle's own edges, wherever seams and morphs move the vertices, so the
lines are those edges at every LoD level. A uniform toggles it, like the
overlay modes: no second draw and no shader recompile. A separate line
material would draw the same edges but compile a pipeline of its own. The
editor's overlay toolbar toggles the wireframe and saves it in the browser
with the other view settings.

### Slope overlay

An overlay colours the surface by slope, on a ramp from 0° to 60° and above,
and highlights everything steeper than a maximum walkable angle, 45° by
default. The angle comes from the same finite-difference normal as the
lighting. The overlay and the angle are view settings: `TerrainView.overlay`
and `TerrainView.walkableSlope`, in degrees from 0 to 90, set from the
editor's overlay toolbar and saved in the browser. The ramp runs from
green on flat ground through yellow to orange at 60°; steeper than the
walkable angle is red.

### Overview map

A coarse height and colour map of the whole world, one sample per 16 m, always
in memory. Nodes beyond the stream radius draw from it, so the horizon is
never empty. It is rebuilt from the chunks that change.

- A sample is the height at its 16 m grid point, unchanged, so the overview
  and a loaded chunk agree wherever they meet. A spire thinner than 16 m
  between grid points is missing from the overview until its chunk loads.
- A chunk owns the 4×4 samples at local multiples of 16, computed from its own
  heights only, its last 1 m step extended past the far edges, so every client
  and the server derive the same values. Adding, removing or writing a chunk
  updates its own samples and no other.
- Each chunk also has a detail measure, `Terrain.overview.detail(coord)`: the
  largest height, in metres, between a 1 m sample and the overview surface, and
  the largest angle, in degrees, between a 1 m cell's normal and the overview's.
  A chunk known only from the network keeps the measure sent with its samples;
  samples without one leave it unknown. The stream can load the far chunks
  whose measure passes its detail thresholds, which the editor leaves off; see
  [Collaboration](./collaboration.md#streaming).
- `Terrain.overview` holds them. The asset file and the room snapshot
  list each chunk's samples, so a client knows the far terrain without loading
  its chunks; loading a chunk derives its samples from its heights. The server
  recomputes every chunk's samples from its parts when it loads a terrain.
- A chunk streamed in fades from its overview to its heights over half a
  second, so crossing the stream radius does not pop.
- Each sample also holds a dominant material: the slot with the highest weight
  in the splat texel at its grid point, one byte. The view colours it with
  that material's mean albedo, so changing a material's image recolours the horizon
  without changing the data, and the server never decodes an image.
- A vertex or fragment on an unloaded chunk reads the overview, interpolated
  bilinearly between its four nearest samples; on a loaded chunk it reads the
  chunk's heights. The height is a function of position only, so two nodes
  sharing an edge always agree and no crack opens where loaded ground meets
  unloaded ground. A chunk's apron reads an unloaded neighbour the same way.
- The view keeps the overview in one 1024×1024 `RGBA32F` texture, four texels per
  chunk on each axis, indexed by chunk coordinates modulo 256 like the
  lookup texture: height, dominant material, and the slope along X and Z
  measured across the neighbouring samples. A fragment on an unloaded chunk
  blends the four nearest slopes for its normal, so far ground is lit
  smoothly instead of one flat facet per 16 m cell. The lookup marks each known chunk, loaded or not; fragments
  on unknown ground are discarded. A height read on unknown ground takes the
  nearest sample of a known neighbour, as the CPU sampling does, so the map's
  last row of vertices stays level with its edge.
- The quadtree covers every known chunk. An unloaded chunk's node bounds span
  its overview samples and those of the chunks east, north and north-east of
  it, which bound the interpolated surface.

### Points of interest

A point of interest is a set of chunks picked by a designer, such as a
mountain seen from far away. It has:

- a name;
- an LoD bias, a factor from 1 to 8, 2 by default, that multiplies the LoD
  distance bands over its chunks, so they are refined earlier than distance
  alone would;
- a minimum detail level kept at any distance, from 0 (the 32 m leaf) to 5
  (the 1024 m region root), 3 by default (256 m nodes);
- a priority for streaming its chunks in, from 0 to 9, 0 by default, the
  highest first.

A chunk can belong to several points of interest; the largest bias, the
finest minimum level and the highest priority apply.

The stream keeps the chunks of every point of interest loaded at any
distance, so the minimum level is drawn from their heights, not from the
overview. They fill the layers the stream circle leaves free, highest priority
first and nearest first within a priority; a chunk that finds no free layer
falls back to the overview. The circle's share counts every known chunk out to
the unload radius, loaded or not, so the camera moving never needs more than
the 256 layers. A chunk takes the highest priority of the points of interest
naming it, and the choice is made again whenever the camera enters another
chunk or a point of interest changes.

In the quadtree, a node takes the largest bias and the finest minimum level
of the point-of-interest chunks under it. Its distance bands are multiplied
by the bias. A node coarser than the minimum level is refined whatever its
distance, and a node past its range, even past the coarsest range, is still
drawn at the minimum level when no node above it can draw it. Two nodes of
different biases at one level draw the same surface and need no seam.

The Points of interest pane lists them with their chunk counts in a Points
folder, whose **+** button creates one named "Point of interest N" and
selects it, and whose trash button removes the selected one. Selecting one
tints its chunks amber and opens a folder named after it with its name, LoD
bias, minimum detail and priority, each edit one undo step. Its "Edit chunks" toggle lets a click or drag on the
terrain add chunks to it, Ctrl+click remove them, a drag being one undo step;
a ghost outlines the chunk under the cursor, and the brushes and the Chunks
tool rest while the toggle is on. Removing the point of interest ends the
editing.

Points of interest are part of the asset: the manifest lists them, at most
64, each with its chunks, and the join snapshot carries them to every member.
A point of interest may name chunks that do not exist, such as ones removed
since; they are skipped wherever its chunks are used.

## Future tessellation

Not in V1, but the design keeps room for it. WebGPU has no tessellation
stage; the way to get one is subdivision in compute shaders, such as
concurrent binary trees: triangles are split by longest-edge bisection,
according to distance, screen error or curvature, and drawn with one indirect
draw. New vertices sample the height texture, and each material can add
displacement from its height map.

Resolution tiers give detail that can be sculpted. Tessellation would add
automatic detail near the camera. The two stack.

What V1 keeps for it:

- Node meshes come from a `NodeMeshProvider`.
- Materials have a height map and a `displacementScale`, 0 and unused in V1.
- Heights, holes and splat are textures. Brushes, height queries and exports
  read the data, never the mesh.

To check before starting: compute and indirect draw support in three.js's
`WebGPURenderer`.

## Holes

One bit per base-grid quad marks a hole. On a refined chunk, holes follow the
finer grid.

- The fragment shader discards hole cells. Near levels could also drop them
  from the index buffer; V1 does not.
- A coarse LoD cell is dropped when any quad under it is a hole. The view
  uploads each chunk's mask as a max pyramid, 128×64 bytes per layer, so the
  test is one texture read at the cell size of the node's spacing.
- Heights and splat under a hole are kept. Filling the hole brings the surface
  back as it was.
- Refining a chunk turns each hole quad into the 4 or 16 quads under it.
  Coarsening makes a quad a hole when any finer quad under it is one, so an
  opening never closes by accident.
- The overview ignores holes. A hole on a chunk that is not loaded is not
  drawn; holes are meant as cave openings, too small to show from that far.

Accepted drawbacks:

- Openings are blocky: 1 m quads, or 0.5 m and 0.25 m on refined chunks. A
  cave entrance mesh is expected to cover the rim.
- Far away, a hole looks slightly larger, because of the coarse-cell rule.
- Normals along the rim need care to avoid light leaks.
- Colliders have to honor the mask once physics arrives.

## Data per chunk

| Channel | Format | Size at ×1 |
|---|---|---|
| Heights | `Float32`, one per sample | 64×64 |
| Splat indices | `RGBA8`: the four strongest materials | 128×128, 0.5 m per texel |
| Splat weights | `RGBA8`: their weights, summing to 255 | 128×128 |
| Holes | One bit per quad | 64×64 |
| Tier | 1, 2 or 4 | One value |

Tiers multiply the height and hole sizes. The splat resolution does not
change with the tier. Heights, splat and holes are stored as three asset
parts per chunk; a chunk without holes has no hole part.

On the GPU, heights live in an `R32F` texture array per tier with a layer per
chunk, so a node spanning many chunks is still one draw. A 256×256 lookup texture,
indexed by chunk coordinates modulo 256, gives each chunk's layer and its own
coordinates, which rejects a chunk 256 away that shares the slot. Splat and
hole maps will follow the same layout. An edit re-uploads the layers it
changed.

A layer is 68×68 at ×1, 132×132 at ×2 and 260×260 at ×4: the chunk's own
samples plus a two-sample apron on every side, copied from the neighbours, or
interpolated on a neighbour's own grid when the tiers differ. The apron gives the mesh its last row
and column, and gives the normals, which blend the gradients of four samples,
their neighbours across the edge. An edit on an edge tile also rewrites the
matching strip of the neighbour's apron. Where no neighbour exists, the apron repeats the chunk's outer row,
which leaves a flat 1 m strip along the edge of the world.

## Import and export

Both work on a rectangle of chunks, the whole terrain by default, from the
Import and export pane. Its Chunks folder sets the rectangle, and Whole
terrain in its header resets it; the Heightmap and Splat map folders carry
Export and Import… in their headers. An image side stops at 16384 px. Each
exported file downloads on its own, so a browser may ask once to allow several
downloads.

- **Heightmap.** A 16-bit PNG or RAW at the resolution of a chosen tier.
  Values map the exported range, lowest to highest height, which is written to
  a sidecar JSON and shown in the dialog. Import asks for the target rectangle
  and the height range, creates the chunks it lacks, and is one undo step. An
  image of another size is stretched over the rectangle bilinearly, and an odd
  side is read as a closing row, so a 1025 px map fits 1024 samples exactly.
  An 8-bit PNG spans the same range, a colour PNG gives its first channel, and
  palette and interlaced PNGs are refused. The image's top row is the lowest Z.
  Importing at another tier moves each chunk to that tier and keeps its holes;
  a rectangle is refused when it leaves the coordinate range, passes the chunk
  cap, or would add chunks touching no existing one. Ground the rectangle has
  no chunk for exports at the lowest height.
- **Splat map.** One grayscale PNG per material used in the rectangle, named
  after the material, 0 to 255 per texel. Import matches masks to materials by
  name, or lets the user pick, and keeps the four strongest materials per
  texel, scaled to sum to 255. A texel no mask covers stays as it was, and
  import paints only chunks that exist.

A rectangle can reach past the stream radius. `TerrainStream.read` returns
the contents of any chunk: a loaded one from memory, the others by subscribing
to their parts in batches of 64 chunks and unsubscribing once they arrive, so
they never take a view layer. Import reads the chunks it replaces this way and
builds its commands and their inverses together, so undo and redo work whether
or not a chunk is loaded. A plan is checked when it commits: if the rectangle's
chunks or their tiers changed since the read, nothing is written. Undo follows
the rule strokes do: the step is skipped when a chunk it touches is loaded or
unloaded differently from when it was made, since a chunk not loaded cannot
show what peers did to it.

## Packages

### `@jolly-pixel/asset.terrain`

`packages/assets/terrain`, laid out like `packages/assets/voxel-map`:

- `src/asset/`: the kind and its handler, the asset file, the chunk parts and
  the pack a game loads.
- `src/model/`: the command schema, `TerrainDocument`, `TerrainPreview`, the
  displayed copy that layers live strokes over the confirmed tiles, and the
  import plan.
- `src/model/command/`: one spec per command: what it accepts, applies,
  inverts, writes and touches.
- `src/network/`: `protocol/` parses and upcasts commands, `live/` relays
  strokes in progress, and `sync/` keeps the document in step with the room.
- `src/history/`: the `CommandHistory` registration.
- `src/runtime/`: the loader a game opens a terrain with, the physics of the
  `Terrain` scene component, and `TerrainMaterialBridge`, which feeds
  a terrain's materials and their images into a `TerrainView`.

### `@jolly-pixel/terrain.renderer`

`packages/terrain-renderer`, laid out like `packages/voxel-renderer`:

- `src/terrain/`: `Terrain`, `TerrainChunk`, `OverviewMap` and the surface
  queries. Headless; runs in Node. `channel/` holds the byte codecs and tile
  access of heights, splat and holes.
- `src/model/`: `TerrainModel`, a terrain with its materials and points of
  interest, and its manifest.
- `src/stream/`: `TerrainStream`, which picks the chunks to load.
- `src/brush/`: the sculpt, ramp, paint and hole stamps.
- `src/view/`: `TerrainView`, which follows a `TerrainChanges`, quadtree selection, `ChunkTextureStore`, the
  streaming budget, and `MaterialTextureLoader`, which decodes material images
  into the view.
- `src/view/shading/`: TSL nodes for height sampling, level seams, dither swaps, splat, holes
  and debug overlays.
- `src/plugins/engine/`: the `TerrainRenderer` component and the `Terrain` scene
  component, so a game renders terrain without the editor.
- `src/io/`: heightmap and splat map import and export, 16-bit PNG and RAW,
  and the raster grids an import or export reads.

### `@jolly-pixel/editor.terrain`

This package:

- `boot/`: the editor's entry; it creates the `TerrainEditing` stores, loads
  the scene and mounts the shell.
- `editing/`: the `TerrainEditing` contract the scene and shell share.
- `shell/`: everything that reaches the page, from toolbars to panels.
- `access/`: room rights per capability.
- `keybindings/`, with `preferences.ts` at the root: rebindable shortcuts.
- `state/`: stores shared by features, such as the tool settings and the
  selected material.
- `sceneComponents/`, `viewer/`: what the scene editor loads to show a
  terrain, see [terrains in a scene](#terrains-in-a-scene).
- `scene/`, `shared/`.
- `features/{brush,sculpt,paint,holes,materials,chunks,poi,overlays,exchange}/`,
  each split into `model/`, `rendering/`, `toolbar/`, `panel/` and
  `collaboration/` as needed. `brush/` holds what every brush tool shares;
  `sculpt/` holds the height tools.
