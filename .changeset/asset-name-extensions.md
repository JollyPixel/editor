---
"@jolly-pixel/desktop": patch
---

The asset browser keeps any extension the asset's kind supports when you create or rename an asset, so `config.json` is created as a JSON text file instead of `config.json.md`. Ending a name with the extension of another kind, such as `logo.png` for a text asset, is now refused.
