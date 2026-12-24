// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  loadJSON,
  pathUtils
} from "../src/index.ts";

test("pathUtils splits a path on either slash, a leading dot being no extension", () => {
  const cases: [path: string, dir: string, name: string, ext: string][] = [
    ["models\\car/body.old.GLB", "models/car/", "body.old", ".GLB"],
    ["body.obj", "", "body", ".obj"],
    ["a.b/.env", "a.b/", ".env", ""]
  ];
  for (const [path, dir, name, ext] of cases) {
    assert.deepEqual(pathUtils.parse(path), { dir, base: name + ext, name, ext }, path);
  }
});

test("loadJSON returns the parsed body, or names the URL it could not load or parse", async(t) => {
  const responses = [
    Response.json({ id: 1 }),
    new Response("{}", { status: 404, statusText: "Not Found" }),
    new Response("{")
  ];
  t.mock.method(globalThis, "fetch", async() => responses.shift());
  assert.deepEqual(await loadJSON("a.json"), { id: 1 });
  await assert.rejects(loadJSON("a.json"), /Failed to load JSON from 'a.json': Not Found/);
  await assert.rejects(loadJSON("a.json"), /Failed to parse JSON from 'a.json'/);
});
