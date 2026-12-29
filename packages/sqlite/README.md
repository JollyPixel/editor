# @jolly-pixel/sqlite

SQLite databases for Node.js, opened with one configuration

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/sqlite
# or
$ yarn add @jolly-pixel/sqlite
```

## 👀 Usage example

```ts
import { SqliteDatabase } from "@jolly-pixel/sqlite";
import * as z from "zod";

const levelSchema = z.object({
  id: z.number(),
  name: z.string()
});

using db = await SqliteDatabase.open("./state/levels.db");
db.exec("CREATE TABLE IF NOT EXISTS levels (id INTEGER PRIMARY KEY, name TEXT NOT NULL)");
db.run("INSERT INTO levels (name) VALUES (?)", "Forest");

const levels = db.all(levelSchema, "SELECT id, name FROM levels");
console.log(levels);
```

## 📚 API

- [SqliteDatabase](./docs/SqliteDatabase.md): `SqliteDatabase`, `IN_MEMORY_LOCATION`, `databaseFiles`
- [ReplicatedDatabase](./docs/ReplicatedDatabase.md): `ReplicatedDatabase`, `replicationFolder`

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
