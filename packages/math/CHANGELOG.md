# @jolly-pixel/math

## 1.2.0

### Minor Changes

- [#1438](https://github.com/JollyPixel/editor/pull/1438) [`f10ca1a`](https://github.com/JollyPixel/editor/commit/f10ca1ab43e787763c031ab16017385dc67e62dc) Thanks [@fraxken](https://github.com/fraxken)! - Add `decodeGrayPng` and `encodeGrayPng` to `@jolly-pixel/image` for single-channel 8- and 16-bit images such as heightmaps, and a `maxSide` option on `decodePng` and `decodeGrayPng` that rejects oversized images before decompressing them. Add `vec3.dot` and a scalar `lerp` to `@jolly-pixel/math`.

- [#1510](https://github.com/JollyPixel/editor/pull/1510) [`8a6455d`](https://github.com/JollyPixel/editor/commit/8a6455d0a5e50c7ffc11e2758781522a3d20e12b) Thanks [@fraxken](https://github.com/fraxken)! - `mat4.decompose` and `quat.lookAt` no longer return NaN for a zero scale, a zero `up` or a non-unit `up` parallel to the view. `Easing` now clamps bezier `y1` and `y2` to the new `EASING_BOUNDS.y`, `[-10, 10]`.

## 1.1.0

### Minor Changes

- [#1381](https://github.com/JollyPixel/editor/pull/1381) [`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98) Thanks [@fraxken](https://github.com/fraxken)! - Add `Easing` (math, re-exported by ecs) to evaluate and edit easing curves stored as JSON, `@SceneProperty({ type: "Easing" })` behavior fields, and the `jolly-easing` field with its `jolly-easing-editor` curve editor in ui.
