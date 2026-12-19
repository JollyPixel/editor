---
"@jolly-pixel/network": minor
"@jolly-pixel/asset-server": minor
---

`@jolly-pixel/network/testing` gains a standalone, typed `FakeRoom` that plays the server, and `FakeGrants`. A fake room's `clientId` can be `null`, and `mockAssetRoom()` returns a `FakeRoom`: call `receive()` instead of `deliver()`.
