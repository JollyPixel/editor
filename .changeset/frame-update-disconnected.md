---
"@jolly-pixel/ui": patch
---

`FrameUpdateController` no longer keeps rendering an element that was removed from the page, and resumes a pending update when the element is attached again.
