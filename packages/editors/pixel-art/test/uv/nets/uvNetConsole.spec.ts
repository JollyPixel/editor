// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import { PixelDocument } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { UvNetLibrary } from "../../../src/uv/nets/UvNetLibrary.ts";
import { uvNetConsole } from "../../../src/uv/nets/uvNetConsole.ts";

describe("uvNetConsole", () => {
  test("picks the open texture's default net by id, and rejects an unknown one", async() => {
    const commands = new CommandConsole();
    const uvNets = new UvNetLibrary();
    uvNetConsole(commands, { uvNets });
    async function run(
      line: string
    ): Promise<string[]> {
      const printed = await commands.submit(line);

      return printed.map((entry) => entry.text);
    }

    assert.deepEqual(await run("/pixelart.nets.default cross"), ["No texture is open"]);
    assert.equal(uvNets.defaultId, "packed");

    const texture = new PixelDocument({ size: { x: 1, y: 1 } });
    uvNets.document = texture;
    assert.deepEqual(await run("/pixelart.nets.default cross"), ["Regions now unfold with Cross"]);
    assert.deepEqual(await run("/pixelart.nets.default nope"), ["Unknown UV net \"nope\""]);
    assert.equal(texture.uvNets.defaultId, "cross");
    assert.deepEqual(
      await run("/pixelart.nets.list"),
      ["packed  Packed  (locked)", "cross  Cross  (default, locked)"]
    );
  });
});
