---
"@jolly-pixel/asset-server": patch
---

`PackageResolver.locate` and `resolve` now throw a `TypeError` for a specifier that is neither a package name nor a `./` or `../` path, such as an absolute path, instead of resolving it.
