# @jolly-pixel/utils

Small standalone helpers

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/utils
# or
$ yarn add @jolly-pixel/utils
```

## 👀 Usage example

```ts
import {
  errorMessage,
  formatBytes,
  is
} from "@jolly-pixel/utils";
import { saveFile } from "@jolly-pixel/utils/dom";

const theme = localStorage.getItem("theme");
if (is.member(theme, ["light", "dark"])) {
  theme;  // "light" | "dark"
}

try {
  const blob = await exportLevel();
  saveFile(blob, `level (${formatBytes(blob.size)}).json`);
}
catch (error) {
  console.warn(`Export failed: ${errorMessage(error)}`);
}
```

## 📚 API

- [is](./docs/is.md): `is.object`, `is.plainObject`, `is.member`
- [Types](./docs/types.md): `DistributiveOmit`, `DeepReadonly`, `Simplify`, `WritableKey`
- [Errors](./docs/error.md): `asError`, `errorMessage`
- [JSON](./docs/json.md): `parseJsonObject`
- [Numbers](./docs/number.md): `clamp`, `wrap`, `roundTo`, `formatBytes`
- [Paths](./docs/path.md): `fileExtension`
- Bytes
  - [Base64](./docs/bytes/base64.md): `encodeBase64`, `encodeBase64Url`, `decodeBase64`
  - [Hashes](./docs/bytes/hash.md): `sha256Hex`
- Async
  - [TaskChain](./docs/async/TaskChain.md): runs async tasks one at a time
  - [InFlight](./docs/async/InFlight.md): shares one pending run per key
  - [Delays](./docs/async/delay.md): `delay`, `yieldToEventLoop`
  - [withTimeout](./docs/async/withTimeout.md): rejects when a promise takes too long
  - [mapConcurrently](./docs/async/mapConcurrently.md): runs a task per item, a few at a time
- [Teardown](./docs/teardown/Teardown.md): `Teardown`, `AsyncTeardown`, release steps run in reverse
- [DOM](./docs/dom.md): `saveFile`

## ✨ Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
