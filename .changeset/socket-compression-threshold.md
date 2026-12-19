---
"@jolly-pixel/network": minor
"@jolly-pixel/desktop": patch
---

`WebsocketTransport` now applies its compression `threshold`, 1024 bytes by default instead of 64, so busy rooms no longer stall. A `CommandReconciler`'s `keys` must depend only on the command body. `ServerConnection.receive` returns nothing when it handled the message synchronously: `await` it instead of chaining `.then`.
