// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import { Window } from "happy-dom";

// Import Internal Dependencies
import {
  pickFiles,
  saveFile
} from "#src/dom.ts";

describe("dom", () => {
  const window = new Window();
  const clicked: any[] = [];
  before(() => {
    window.HTMLElement.prototype.click = function click() {
      clicked.push(this);
    };
    Reflect.set(globalThis, "document", window.document);
  });
  after(async() => {
    Reflect.deleteProperty(globalThis, "document");
    await window.happyDOM.close();
  });

  test("saveFile downloads the blob, then releases its URL", async() => {
    saveFile(new Blob(["bytes"]), "door.ogg");

    const { download, href } = clicked.pop();
    assert.equal(download, "door.ogg");
    assert.equal(await resolveObjectURL(href)?.text(), "bytes");
    await setTimeout(1);
    assert.equal(resolveObjectURL(href), undefined);
  });

  test("pickFiles resolves with the chosen files, or none when cancelled", async() => {
    const file = new File([], "a.gpl");
    const chosen = pickFiles({ accept: ".gpl", multiple: true });
    const input = clicked.pop();
    assert.deepEqual([input.type, input.accept, input.multiple], ["file", ".gpl", true]);
    Object.defineProperty(input, "files", { value: [file] });
    input.dispatchEvent(new window.Event("change"));
    assert.deepEqual(await chosen, [file]);

    const cancelled = pickFiles();
    const single = clicked.pop();
    assert.deepEqual([single.accept, single.multiple], ["", false]);
    single.dispatchEvent(new window.Event("cancel"));
    assert.deepEqual(await cancelled, []);
  });
});
