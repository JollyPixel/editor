# AGENTS.md

three.js WebGPU gotchas live in `packages/three/AGENTS.md`.

## Consumers

- `assets/voxel-map` and the editors load this package from `dist/`, so their
  typecheck and tests read stale types until `pnpm run build` runs here.
- The examples resolve `@jolly-pixel/voxel.renderer` to `src/` through the
  `vite.config.ts` alias and `examples/tsconfig.json` `paths`. A new subpath
  imported by an example needs an entry in both, or `dist` and `src` classes
  clash.

## Indirect chunk draws

- They need `indirect-first-instance`. Without it, and on WebGL, chunks draw
  every face.
- Keep every chunk's records in the one buffer the view shares. One indirect
  buffer per chunk cost about 2 ms of CPU per frame in Chrome.
- Write records when a chunk's geometry is built, never during a draw: three.js
  uploads a buffer once per `render()` call.
- The shadow map renders between a chunk's `onBeforeRender` and its draw, so
  `PulledChunkMesh` restores the records the nested pass replaced.

## Testing

- Mesh worker specs run in-process over `MessageChannel` pairs
  (`test/helpers/meshWorkers.ts`). Dispose engines in `afterEach`, or open
  ports keep `node:test` alive.
