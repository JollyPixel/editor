# @jolly-pixel/sqlite

## 1.1.0

### Minor Changes

- [#1543](https://github.com/JollyPixel/editor/pull/1543) [`6a7dba6`](https://github.com/JollyPixel/editor/commit/6a7dba619ae1af97a4bedff6a8b2023cc3d97fa3) Thanks [@fraxken](https://github.com/fraxken)! - Add `ReplicatedDatabase`, which copies a SQLite database to S3 and restores it when its file is missing. `persistence.sqlite()` also takes an open `SqliteDatabase`. `ProjectFile` emits `changed` after each write. Files projected from an event log that was since rolled back are written again.

### Patch Changes

- Updated dependencies [[`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c), [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41), [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a)]:
  - @jolly-pixel/utils@1.2.0
