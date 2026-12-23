// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import {
  AssetId,
  AssetKind
} from "../src/index.ts";

for (const { Identifier, invalid, message } of [
  {
    Identifier: AssetId,
    invalid: ["", " "],
    message: /must not be empty/
  },
  {
    Identifier: AssetKind,
    invalid: ["", " ", "pixel:art", "pixel@art"],
    message: /kind must be non-empty without ":" or "@"/
  }
]) {
  test(`${Identifier.name} validates, compares and serializes its value`, () => {
    const hero = new Identifier("hero");

    assert.equal(Identifier.from(hero), hero);
    assert.ok(hero.equals(Identifier.from("hero")));
    assert.ok(!hero.equals(new Identifier("villain")));
    assert.equal(`${hero}`, "hero");
    assert.equal(JSON.stringify({ hero }), "{\"hero\":\"hero\"}");
    for (const value of invalid) {
      assert.throws(() => new Identifier(value), { name: "TypeError", message });
    }
  });
}
