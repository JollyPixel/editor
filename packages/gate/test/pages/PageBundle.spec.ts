// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PageBundle,
  type PageContent
} from "../../src/index.ts";
import {
  PAGE_BUILD,
  readPageContent
} from "../helpers/gate.ts";

// CONSTANTS
const kShell = "<!DOCTYPE html><html><head><title>JollyPixel</title></head><body></body></html>";

describe("PageBundle", () => {
  test("names the page and hands it its content, which no text can break out of", () => {
    const bundle = new PageBundle(kShell);
    const content: PageContent = {
      view: {
        kind: "message",
        title: "<Sign-in & co>",
        message: "</script><script>alert(1)</script>",
        backHref: "/_gate/"
      },
      footerLinks: []
    };

    const page = bundle.document(content);

    assert.ok(page.includes("<title>&lt;Sign-in &amp; co&gt; - JollyPixel</title>"));
    assert.equal(page.match(/<\/script>/gu)?.length, 1);
    assert.deepEqual(readPageContent(page), content);
  });

  test("sends a relay on to its destination before any script runs", () => {
    const page = new PageBundle(kShell).document({
      view: { kind: "relay", href: "/p/demo/?a=1&b=\"2\"" },
      footerLinks: []
    });

    assert.ok(page.includes(
      "<meta http-equiv=\"refresh\" content=\"0;url=/p/demo/?a=1&amp;b=&quot;2&quot;\">"
    ));
  });

  test("reads a build with its assets, typed by extension", async() => {
    const bundle = await PageBundle.read(PAGE_BUILD);

    assert.equal(bundle.asset("gate.js")?.contentType, "text/javascript; charset=utf-8");
    assert.equal(bundle.asset("index.html"), undefined);
    assert.match(bundle.document({
      view: { kind: "relay", href: "/" },
      footerLinks: []
    }), /<script type="module" src="\/_gate\/assets\/gate\.js"><\/script>/);
  });

  test("refuses a folder without a build, or a page without a title", async() => {
    await assert.rejects(
      PageBundle.read(new URL("../fixtures/missing/", import.meta.url)),
      /run "pnpm --filter @jolly-pixel\/gate run build" first/
    );
    assert.throws(() => new PageBundle("<html><head></head></html>"), /no <title>/);
  });
});
