---
"@jolly-pixel/accounts": minor
---

`throttle.attempts` now counts per client address and the new `throttle.usernameAttempts` per username, so one address cannot lock an account out. Add `Accounts.hasPassword()`; avatars must be PNG, JPEG, WebP, GIF or AVIF.
