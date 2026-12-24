---
"@jolly-pixel/runtime": major
---

A custom `logger` only needs `step()`. Remove `warn()` from object literals typed as `RuntimeLogger`: the runtime never called it.
