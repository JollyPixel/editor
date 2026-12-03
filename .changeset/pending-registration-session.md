---
"@jolly-pixel/accounts": minor
---

A registration that waits for an admin's approval now signs the account in server-wide: `AccountsRealm.register` returns its session `cookie`, while the project still refuses the account until approved.
