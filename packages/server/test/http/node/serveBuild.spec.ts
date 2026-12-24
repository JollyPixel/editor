// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { serveBuild } from "#src/http/node/serveBuild.ts";
import {
  BUNDLE,
  HASHED_BUNDLE,
  INDEX_HTML,
  PASSED_ON_STATUS,
  createDist,
  listen,
  type PagesServer
} from "#src/testing.ts";

describe("serveBuild", () => {
  let dist: string;
  let server: PagesServer;

  before(async() => {
    dist = await createDist();
    server = await listen(serveBuild(dist));
  });

  after(async() => {
    await server[Symbol.asyncDispose]();
    await fs.rm(path.dirname(dist), { recursive: true });
  });

  test("lets browsers keep hashed assets for good, and no other file", async() => {
    const hashed = await server.fetch(`/${HASHED_BUNDLE}`);

    assert.equal(await hashed.text(), BUNDLE);
    assert.equal(hashed.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(await (await server.fetch("/")).text(), INDEX_HTML);
    for (const pathname of ["/", "/assets/index.js", "/main.css"]) {
      const { headers } = await server.fetch(pathname);

      assert.doesNotMatch(headers.get("cache-control") ?? "", /immutable/, pathname);
    }
  });

  test("serves nothing hidden or outside the build", async() => {
    for (const pathname of ["/.env", "/..%2Foutside.txt", "/escape/outside.txt", "/missing.js"]) {
      const response = await server.fetch(pathname);

      assert.ok([403, 404, PASSED_ON_STATUS].includes(response.status), pathname);
      assert.doesNotMatch(await response.text(), /secret/, pathname);
    }
  });
});
