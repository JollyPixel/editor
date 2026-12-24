---
"@jolly-pixel/history": patch
---

Calling `undo`, `redo` or `removeScope` from a `CommandHistory` listener while an undo runs no longer refuses or replays a step that already left the history.
