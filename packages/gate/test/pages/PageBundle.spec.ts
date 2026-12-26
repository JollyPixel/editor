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
import { readPageContent } from "../helpers/ServedGate.ts";

describe("PageBundle", () => {
  test("hands the page a title, a refresh and content that no text can break out of", () => {
    const bundle = new PageBundle("<head><title>JollyPixel</title></head>");
    const message: PageContent = {
      view: {
        kind: "message",
        title: "<Sign-in & co>",
        message: "</script><script>alert(1)</script>",
        backHref: "/_gate/"
      },
      footerLinks: []
    };

    const page = bundle.document(message);
    const relay = bundle.document({
      view: { kind: "relay", href: "/p/demo/?a='1'&b=\"2\"" },
      footerLinks: []
    });

    assert.ok(page.startsWith("<head><title>&lt;Sign-in &amp; co&gt; - JollyPixel</title><script"));
    assert.equal(page.match(/<\/script>/gu)?.length, 1);
    assert.ok(page.endsWith("</script></head>"));
    assert.deepEqual(readPageContent(page), message);
    assert.ok(relay.includes(
      "<meta http-equiv=\"refresh\" content=\"0;url=/p/demo/?a=&#39;1&#39;&amp;b=&quot;2&quot;\"><script"
    ));
  });

  test("refuses a folder without a build, or a page without a title", async() => {
    await assert.rejects(
      PageBundle.read(new URL("../fixtures/missing/", import.meta.url)),
      /run "pnpm --filter @jolly-pixel\/gate run build" first/
    );
    assert.throws(() => new PageBundle("<html><head></head></html>"), /no <title>/);
  });
});
