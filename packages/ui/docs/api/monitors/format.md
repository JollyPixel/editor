# Monitor formatting functions

Formatters for `jolly-monitor`, `jolly-graph` and facade monitor options,
exported from the root entry point.

`formatInteger`, `formatCount`, `formatDecimal`, `formatMilliseconds` and
`formatPercent` are re-exported from `@jolly-pixel/utils`, which documents
them.

### `formatVector(value: Vec2Like | Vec3Like | Vec4Like, precision?: number): string`

Comma-joined axes, two decimals by default.
