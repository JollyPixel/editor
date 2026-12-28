---
"@jolly-pixel/color": patch
"@jolly-pixel/desktop": patch
---

OKHSV and OKHSL conversions keep saturated colors: deep blues no longer shift by up to 4 levels, so typing one RGB channel in the color picker leaves the others unchanged.
