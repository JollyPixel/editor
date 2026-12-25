// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { UVNet } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { UvNetController } from "../../../src/uv/nets/UvNetController.ts";
import { UvNetLibrary } from "../../../src/uv/nets/UvNetLibrary.ts";
import { FakeCanvas } from "../../fixtures/canvas.ts";
import { createHost } from "../../fixtures/host.ts";

// CONSTANTS
const kStripRows = [[["front"], ["back"]]];

describe("UvNetController", () => {
  test("hands canvases the active texture's default net as the texture, default or library changes", () => {
    const first = new FakeCanvas();
    first.document.saveUvNet({ id: "strip", name: "Strip", rows: kStripRows });
    first.document.changeDefaultUvNet("strip");
    const second = new FakeCanvas();
    let active = first;
    const adopted: UVNet[] = [];
    const host = createHost();
    const controller = new UvNetController(host, {
      canvas: () => active.asCanvas(),
      dialog: () => Promise.reject(new Error("no dialog here")),
      adopt: (net) => adopted.push(net)
    });
    const replaced = controller.library;
    const cross = replaced.get("cross")?.net.rows;

    host.connect();
    controller.followActiveTexture();
    active = second;
    controller.followActiveTexture();
    second.document.changeDefaultUvNet("cross");
    controller.library = new UvNetLibrary();
    assert.equal(controller.library.document, second.document);
    assert.equal(replaced.document, null);
    second.document.changeDefaultUvNet("packed");
    host.disconnect();
    second.document.changeDefaultUvNet("cross");
    controller.library = replaced;
    second.document.changeDefaultUvNet("packed");
    host.connect();
    second.document.changeDefaultUvNet("cross");

    assert.deepEqual(
      adopted.map((net) => net.rows),
      [null, kStripRows, null, cross, cross, null, cross, null, cross]
    );
  });
});
