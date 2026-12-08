---
"@jolly-pixel/pixel-draw.renderer": minor
---

Undoing a placed paste now removes its pixels and clears the selection instead of leaving an empty selection behind. `SelectionChange.before` and `after` (and so `SelectionEdit`) can now be `null` for "no selection": handle `null` where you read them.
