// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { nothing } from "lit";

// Import Internal Dependencies
import { LazyTemplate } from "../../../src/core/reactive/LazyTemplate.ts";
import { recordingHost } from "../../helpers/core/reactive/host.ts";

function templateHost() {
  return {
    ...recordingHost(),
    renderRoot: document.createElement("div")
  };
}

describe("LazyTemplate", () => {
  test("renders nothing until its module is ready", async() => {
    const host = templateHost();
    const lazy = new LazyTemplate(host, () => Promise.resolve());

    assert.equal(lazy.render(() => "dialog"), nothing);

    await lazy.ready();

    assert.equal(lazy.render(() => "dialog"), "dialog");
    assert.equal(host.updates, 1);
  });

  test("loads its module once across concurrent ready calls", async() => {
    let loads = 0;
    const lazy = new LazyTemplate(templateHost(), () => {
      loads++;

      return Promise.resolve();
    });

    await Promise.all([lazy.ready(), lazy.ready()]);
    await lazy.ready();

    assert.equal(loads, 1);
  });

  test("retries a module that failed to load", async() => {
    let loads = 0;
    const lazy = new LazyTemplate(templateHost(), () => {
      loads++;

      return loads === 1 ?
        Promise.reject(new Error("offline")) :
        Promise.resolve();
    });

    await assert.rejects(lazy.ready(), /offline/);
    assert.equal(lazy.render(() => "dialog"), nothing);
    await lazy.ready();

    assert.equal(lazy.render(() => "dialog"), "dialog");
    assert.equal(loads, 2);
  });

  test("queries an element of the template once it is rendered", async() => {
    const host = templateHost();
    const dialog = document.createElement("dialog");
    host.requestUpdate = () => {
      host.renderRoot.append(dialog);
    };
    const lazy = new LazyTemplate(host, () => Promise.resolve());

    assert.equal(await lazy.query("dialog"), dialog);
  });

  test("rejects a query for an element the template did not render", async() => {
    const lazy = new LazyTemplate(templateHost(), () => Promise.resolve());

    await assert.rejects(lazy.query("dialog"), /<dialog> is not rendered/);
  });
});
