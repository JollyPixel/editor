# @jolly-pixel/accounts

## 3.0.0

### Major Changes

- [#1542](https://github.com/JollyPixel/editor/pull/1542) [`a985b14`](https://github.com/JollyPixel/editor/commit/a985b1402633a99216bd75f741bc6c9d9c833c08) Thanks [@fraxken](https://github.com/fraxken)! - Import `SqliteDatabase` from the new `@jolly-pixel/sqlite`, not `accounts/node`, and pass `get` and `all` a zod row schema first. `persistence.sqlite()` files are now owner-only on POSIX, and `createAssetBackend` needs `databaseFiles("events.db")` in `stateIgnores` to git-ignore a SQLite log.

### Minor Changes

- [#1465](https://github.com/JollyPixel/editor/pull/1465) [`c536996`](https://github.com/JollyPixel/editor/commit/c5369968c22ac0adeb277da344ca6cfffc06c76e) Thanks [@fraxken](https://github.com/fraxken)! - Server owners can archive projects and restore or download them, and deleted projects stay restorable for 30 days. `Accounts.forgetRealm(id)` drops everything a removed project left in the accounts database.

- [#1556](https://github.com/JollyPixel/editor/pull/1556) [`9ea23fb`](https://github.com/JollyPixel/editor/commit/9ea23fbf589d3a42ec823ee32c7558413be2d6aa) Thanks [@fraxken](https://github.com/fraxken)! - The studio asks for your password again before giving rights or deleting. Breaking: serve `POST confirm`, pass `confirm` to `AccountsRoster.join()`, and pass a confirm callback last to `AccountsRealm.invite()`, `Invitations.create()` and `AgentTokens.create()`.

- [#1565](https://github.com/JollyPixel/editor/pull/1565) [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e) Thanks [@fraxken](https://github.com/fraxken)! - Turn on Guests in Settings › Project › General to let people without an account watch a project and play its game. The people button in the studio header picks whose cursors and selections you see: everyone, members or only you.

- [#1556](https://github.com/JollyPixel/editor/pull/1556) [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e) Thanks [@fraxken](https://github.com/fraxken)! - A refused WebSocket client can no longer crash the server, sign-in limits count an IPv6 /64 as one address, and share links follow their creator's role. Add `restricted` to `WebsocketTransport` and `AccountsRealm.revokeHolders(role)`.

- [#1528](https://github.com/JollyPixel/editor/pull/1528) [`4ea2034`](https://github.com/JollyPixel/editor/commit/4ea20344d0220116e48288a573aa0c543ff8819d) Thanks [@fraxken](https://github.com/fraxken)! - Tests that sign accounts in can call `setPasswordHashing("weak")` from `@jolly-pixel/accounts/node` or `@jolly-pixel/network/node` to skip the cost of real password hashing.

### Patch Changes

- [#1521](https://github.com/JollyPixel/editor/pull/1521) [`cac31b7`](https://github.com/JollyPixel/editor/commit/cac31b71f806efaa27e4a5b91d030143868f97af) Thanks [@fraxken](https://github.com/fraxken)! - An admin who tries to delete an account is told that only the owner deletes accounts, instead of a message about transferring ownership.
- Updated dependencies [[`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c), [`1de3fd8`](https://github.com/JollyPixel/editor/commit/1de3fd874e77322b068e31f883a93237b992504e), [`2c63e6a`](https://github.com/JollyPixel/editor/commit/2c63e6a1f3812b58f3330442ee2e0890b69c672d), [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e), [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41), [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a), [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e), [`dec18bb`](https://github.com/JollyPixel/editor/commit/dec18bbbb710f9e6689585aaa7ff2f1ba3866294), [`6a7dba6`](https://github.com/JollyPixel/editor/commit/6a7dba619ae1af97a4bedff6a8b2023cc3d97fa3), [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e), [`4ea2034`](https://github.com/JollyPixel/editor/commit/4ea20344d0220116e48288a573aa0c543ff8819d)]:
  - @jolly-pixel/utils@1.2.0
  - @jolly-pixel/network@8.1.0
  - @jolly-pixel/sqlite@1.1.0

## 2.1.0

### Minor Changes

- [#1389](https://github.com/JollyPixel/editor/pull/1389) [`157294e`](https://github.com/JollyPixel/editor/commit/157294ebf68b094606641c2d28448d574bf29084) Thanks [@fraxken](https://github.com/fraxken)! - `throttle.attempts` now counts per client address and the new `throttle.usernameAttempts` per username, so one address cannot lock an account out. Add `Accounts.hasPassword()`; avatars must be PNG, JPEG, WebP, GIF or AVIF.

- [#1372](https://github.com/JollyPixel/editor/pull/1372) [`869f02d`](https://github.com/JollyPixel/editor/commit/869f02dbca23cc13eccbb13a4fa97a5c788b7229) Thanks [@guismojames](https://github.com/guismojames)! - Add invitation links: `AccountsRealm.invitations` creates, lists and revokes them, and the `invitation` option of `AccountsClient` uses one on registration, sign-in or join to become a member with its role, even in an invite-only project.

- [#1313](https://github.com/JollyPixel/editor/pull/1313) [`a2ee3ac`](https://github.com/JollyPixel/editor/commit/a2ee3ac239bc1d8f6b42ba73efc420848e3a6c52) Thanks [@fraxken](https://github.com/fraxken)! - Add `Accounts.owner()`, `createOwner(body)` and `openSession(accountId, secure)` so an app hosting its own server can create the owner and sign it in without HTTP registration, plus `newCredentialsBody` for a new account's credentials.

- [#1366](https://github.com/JollyPixel/editor/pull/1366) [`d999cdc`](https://github.com/JollyPixel/editor/commit/d999cdc87f2d0fb5c43c389af4c210de7f4e6590) Thanks [@guismojames](https://github.com/guismojames)! - Add `Accounts.provision(username)` and `Accounts.named(username)` so a host signing users in through an identity provider can create passwordless accounts, and `AccountsRealm.invite` to add a member with a role.

- [#1309](https://github.com/JollyPixel/editor/pull/1309) [`c3ed6b1`](https://github.com/JollyPixel/editor/commit/c3ed6b194b65a4df11bfc419d48a37fff9db9aab) Thanks [@fraxken](https://github.com/fraxken)! - Agent tokens can carry an avatar: `AgentTokens.replaceAvatar` stores one and `AgentToken.avatar` points at it. `watchProfiles` now reports `{ avatar }` patches, for agents as for members.

- [#1342](https://github.com/JollyPixel/editor/pull/1342) [`379b183`](https://github.com/JollyPixel/editor/commit/379b183fe3f93d50f8003992436b9dd5373071a7) Thanks [@fraxken](https://github.com/fraxken)! - A registration that waits for an admin's approval now signs the account in server-wide: `AccountsRealm.register` returns its session `cookie`, while the project still refuses the account until approved.

- [#1405](https://github.com/JollyPixel/editor/pull/1405) [`83fa128`](https://github.com/JollyPixel/editor/commit/83fa12891ff34d9de3626fda1f1721f1e674cc29) Thanks [@fraxken](https://github.com/fraxken)! - Avatars and game builds a browser already holds come back as a 304. `@jolly-pixel/accounts/node` exports `SqliteDatabase`, whose `run` returns `changes` and `lastInsertRowid`, and `ProjectFile` exposes a `revision` for its current document.

- [#1342](https://github.com/JollyPixel/editor/pull/1342) [`9e97b36`](https://github.com/JollyPixel/editor/commit/9e97b36b2d4453b67328fe656e429f9c65a8651a) Thanks [@fraxken](https://github.com/fraxken)! - Add `Accounts.claim` and `Accounts.claimed` to register the server owner outside any project, refused with `ServerClaimedError` once it has one, and `AccountsRoutesClient` to call account routes that reply without a role.

### Patch Changes

- Updated dependencies [[`07fc4f6`](https://github.com/JollyPixel/editor/commit/07fc4f6e8b72cb30cdd8cef5dd24223a96b3d64f), [`7aeedb0`](https://github.com/JollyPixel/editor/commit/7aeedb025f78af4aeee84c8bd461df6348aab0c0), [`af5c3cd`](https://github.com/JollyPixel/editor/commit/af5c3cd3d03230d86050ac3aa1555feb9d6a48a6)]:
  - @jolly-pixel/network@8.0.0

## 2.0.1

### Patch Changes

- Updated dependencies [[`f711a5f`](https://github.com/JollyPixel/editor/commit/f711a5ff57a7d3513f7d2edb9a469b1f08884b25)]:
  - @jolly-pixel/utils@1.1.1
  - @jolly-pixel/network@7.0.1

## 2.0.0

### Major Changes

- [#1247](https://github.com/JollyPixel/editor/pull/1247) [`042847c`](https://github.com/JollyPixel/editor/commit/042847c4f6607dcd7785e3f3fedd5fef5f373c52) Thanks [@fraxken](https://github.com/fraxken)! - Split server-wide accounts from per-project membership (`accounts.realm()`); roles, access requests, share links and agent tokens belong to a realm.

### Minor Changes

- [#1231](https://github.com/JollyPixel/editor/pull/1231) [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0) Thanks [@fraxken](https://github.com/fraxken)! - Add agent tokens (`accounts.agentTokens`) to connect a local AI agent with its owner's current role, and `isAgentProfile(profile)` to recognize one.
  Revoking the token or changing the owner's role revokes the agent's connections.

- [#1247](https://github.com/JollyPixel/editor/pull/1247) [`6f83ad9`](https://github.com/JollyPixel/editor/commit/6f83ad96f79668f426e90a6f7e183d6f676778ea) Thanks [@fraxken](https://github.com/fraxken)! - Sign-in is server-wide, and accounts join realms with `AccountsRealm.join`. Admins can invite members and the owner can delete accounts.

- [#1240](https://github.com/JollyPixel/editor/pull/1240) [`69ba6ea`](https://github.com/JollyPixel/editor/commit/69ba6ea57e3d74350f44c1b36e361c6c01ad2f8f) Thanks [@fraxken](https://github.com/fraxken)! - Add `server.disconnect(subject)` to close a subject's connections, which agent tokens use to drop an agent while keeping its token.

### Patch Changes

- [#1234](https://github.com/JollyPixel/editor/pull/1234) [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850) Thanks [@fraxken](https://github.com/fraxken)! - Move shared helpers such as `delay`, `withTimeout`, `DeepReadonly` and `sha256Hex` into `@jolly-pixel/utils`.

- [#1192](https://github.com/JollyPixel/editor/pull/1192) [`d26da53`](https://github.com/JollyPixel/editor/commit/d26da53c969781c9c1c3062f6f0b6df2f5b8ecfa) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/utils` for shared helpers; `saveFile` and `formatBytes` move there from `@jolly-pixel/ui`.
- Updated dependencies [[`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`69ba6ea`](https://github.com/JollyPixel/editor/commit/69ba6ea57e3d74350f44c1b36e361c6c01ad2f8f), [`c41299e`](https://github.com/JollyPixel/editor/commit/c41299eab87538146550d8b4576f1516cd62badc), [`033a975`](https://github.com/JollyPixel/editor/commit/033a975db5003d093263c9f9820c0fde7b00ff39), [`d9cb732`](https://github.com/JollyPixel/editor/commit/d9cb7324a3b32509a5e3c9be31f0342bf947053c), [`5494a67`](https://github.com/JollyPixel/editor/commit/5494a67d7495071378b5eae430d51ef034cb5c35), [`0d95f1f`](https://github.com/JollyPixel/editor/commit/0d95f1f55a3020accd4e947a833aa68960267526), [`c1a8763`](https://github.com/JollyPixel/editor/commit/c1a87634da5e6c17e86fc3a1f9fcec587d9a5f64), [`9a805e5`](https://github.com/JollyPixel/editor/commit/9a805e5fa847c30d41495bda22051e1aa6ed02f5), [`24991a6`](https://github.com/JollyPixel/editor/commit/24991a6edf1f7230b9268ffa647151ebe52d808e), [`6f83ad9`](https://github.com/JollyPixel/editor/commit/6f83ad96f79668f426e90a6f7e183d6f676778ea), [`8890073`](https://github.com/JollyPixel/editor/commit/8890073623d0035da1b8b662c1477d217e58a09b), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`a89aeb7`](https://github.com/JollyPixel/editor/commit/a89aeb73fa118659494d3d9410dd9135fc39b551), [`5af0632`](https://github.com/JollyPixel/editor/commit/5af0632f9ae65a6005861f839adb4e97d22c209f), [`f5350de`](https://github.com/JollyPixel/editor/commit/f5350de576d82af8592928a4456f43702befff26), [`a2e6a27`](https://github.com/JollyPixel/editor/commit/a2e6a27dc11dedbd444ea7698158f320f1cb4402), [`f998437`](https://github.com/JollyPixel/editor/commit/f998437cc19077ec578beaf254cc826407e378f5), [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850), [`974ed36`](https://github.com/JollyPixel/editor/commit/974ed36053e2e6aab2a71cbc7e47e3e0fcb77f58), [`d26da53`](https://github.com/JollyPixel/editor/commit/d26da53c969781c9c1c3062f6f0b6df2f5b8ecfa)]:
  - @jolly-pixel/network@7.0.0
  - @jolly-pixel/utils@1.1.0

## 1.1.0

### Minor Changes

- [#943](https://github.com/JollyPixel/editor/pull/943) [`c28ae6b`](https://github.com/JollyPixel/editor/commit/c28ae6be469f6c67136d3106f73202656c4fe435) Thanks [@fraxken](https://github.com/fraxken)! - Add a `masterPassword` for the first registration and admin-approved access requests. The host now serves the HTTP routes (`ACCOUNTS_ROUTES`), and domain errors extend `AccountsError`.

- [#945](https://github.com/JollyPixel/editor/pull/945) [`c0643f9`](https://github.com/JollyPixel/editor/commit/c0643f9978941d93eb2fee7ca4d524fc20e23339) Thanks [@fraxken](https://github.com/fraxken)! - The first account owns the server and can transfer ownership. `new Accounts()` takes `{ database, roles }`, with `AccountsDatabase` replacing `AccountStore`.

- [#1073](https://github.com/JollyPixel/editor/pull/1073) [`8bd8a3f`](https://github.com/JollyPixel/editor/commit/8bd8a3f04ba38872f9db95a83fdbdbb779b72800) Thanks [@fraxken](https://github.com/fraxken)! - `Accounts.replaceRoles(roles, renamed)` moves the accounts and access requests of each renamed role to its new name and revokes them.

- [#945](https://github.com/JollyPixel/editor/pull/945) [`ef2c7fe`](https://github.com/JollyPixel/editor/commit/ef2c7fe37e1d532b745e6462c26bb9f650ccc875) Thanks [@fraxken](https://github.com/fraxken)! - Profiles and avatars update live for every room member, without reconnecting.

- [#963](https://github.com/JollyPixel/editor/pull/963) [`f20007a`](https://github.com/JollyPixel/editor/commit/f20007a1717a9b9bbab779489156c36451be38a0) Thanks [@fraxken](https://github.com/fraxken)! - Add view-only share links: guests see a read-only catalog limited to one asset and what it depends on.

- [#1045](https://github.com/JollyPixel/editor/pull/1045) [`695ee81`](https://github.com/JollyPixel/editor/commit/695ee81072bd90cae25c03e5e850ce214153278b) Thanks [@fraxken](https://github.com/fraxken)! - Rights, roles, kind options and access requests can change without a restart. Accounts store per-account `preferences`. `OrbitFlyCamera` gains `invertY` and touchpad swipe modes.

### Patch Changes

- [#1025](https://github.com/JollyPixel/editor/pull/1025) [`3d53ea9`](https://github.com/JollyPixel/editor/commit/3d53ea9ae1d62eed99cde3dd80a1c8831deedffb) Thanks [@fraxken](https://github.com/fraxken)! - Transports decode the credential into `request.credential` and refuse a malformed one; `readCredential` and `InvalidCredentialError` are removed.

- [#1022](https://github.com/JollyPixel/editor/pull/1022) [`1a9db4f`](https://github.com/JollyPixel/editor/commit/1a9db4f0e48b42c9f23e302e117f24fcd1211e66) Thanks [@fraxken](https://github.com/fraxken)! - Schemas are written with zod instead of JSON Schema (`defineSchema` and `JSONSchema` are removed); kind packages export a zod `optionsSchema`.
- Updated dependencies [[`334fb9b`](https://github.com/JollyPixel/editor/commit/334fb9b31baf67b797f0f9564ac4f6be2c689e11), [`e91817e`](https://github.com/JollyPixel/editor/commit/e91817e4dc21e0f659340de5ab426cdec4d45067), [`35f9459`](https://github.com/JollyPixel/editor/commit/35f94598ed00f46dfd07152c752f8604d6ce436f), [`5af5621`](https://github.com/JollyPixel/editor/commit/5af5621e4223fb97ab38b22530a64c0884d52051), [`176b005`](https://github.com/JollyPixel/editor/commit/176b005c86d6d2e62e6d03780d26cf6f770e2650), [`f174add`](https://github.com/JollyPixel/editor/commit/f174addea4b885bd601976b7fd730a91a0b047c4), [`9123c45`](https://github.com/JollyPixel/editor/commit/9123c4578d791cb8f9d3749e56d2c8268ee87ec7), [`ef2c7fe`](https://github.com/JollyPixel/editor/commit/ef2c7fe37e1d532b745e6462c26bb9f650ccc875), [`12dca6e`](https://github.com/JollyPixel/editor/commit/12dca6e98be8b71f9ef8517edcc17d8e8520fb72), [`c141b45`](https://github.com/JollyPixel/editor/commit/c141b453ebd7191ee44bd98b74825e8b9570264e), [`02172bd`](https://github.com/JollyPixel/editor/commit/02172bd0a88a1db4612b76a41d78e424517f5ba0), [`9bcc044`](https://github.com/JollyPixel/editor/commit/9bcc044e1feaaed69f3344d17bff5b7e7f3ea797), [`c86b214`](https://github.com/JollyPixel/editor/commit/c86b214c710a64428fa251465f3bcd7984471a36), [`85641f5`](https://github.com/JollyPixel/editor/commit/85641f5459de96c87aea28ae1ec5ef564991a760), [`40e16a4`](https://github.com/JollyPixel/editor/commit/40e16a4ae92fdb94931b59e9ba80af52330b1bc4), [`27cff63`](https://github.com/JollyPixel/editor/commit/27cff63c507ae72b62c0299999590c839f2ac492), [`28dae7b`](https://github.com/JollyPixel/editor/commit/28dae7b8ef17f600128ba02cfe33436afadf1c92), [`5fbedf2`](https://github.com/JollyPixel/editor/commit/5fbedf27124e3deb38992f3b70592b9536d9223c), [`8323f7d`](https://github.com/JollyPixel/editor/commit/8323f7d1ac6ccb05c46407561cccf13a85098285), [`13c7153`](https://github.com/JollyPixel/editor/commit/13c7153fcd2cfded9e0f9be6536e0aae8440ba19), [`3d53ea9`](https://github.com/JollyPixel/editor/commit/3d53ea9ae1d62eed99cde3dd80a1c8831deedffb), [`a75ee6d`](https://github.com/JollyPixel/editor/commit/a75ee6dc5ef94c274f0f3b69d8eeff73e018e495), [`e646731`](https://github.com/JollyPixel/editor/commit/e646731d6968af9a58604f5b503950e73dfa9681), [`a1c9713`](https://github.com/JollyPixel/editor/commit/a1c9713eafcdf644030bd565c4e119b84e3cfea8), [`f20007a`](https://github.com/JollyPixel/editor/commit/f20007a1717a9b9bbab779489156c36451be38a0), [`695ee81`](https://github.com/JollyPixel/editor/commit/695ee81072bd90cae25c03e5e850ce214153278b), [`6b9daee`](https://github.com/JollyPixel/editor/commit/6b9daee5304c6bf06fd77086633e682d35640afc), [`e1e86cb`](https://github.com/JollyPixel/editor/commit/e1e86cb232b5e021d839a58b8b68013194308349), [`75902c5`](https://github.com/JollyPixel/editor/commit/75902c51ba6fb64d72d322e9bc73a80e8dcfbce2), [`1a9db4f`](https://github.com/JollyPixel/editor/commit/1a9db4f0e48b42c9f23e302e117f24fcd1211e66)]:
  - @jolly-pixel/network@6.0.0
