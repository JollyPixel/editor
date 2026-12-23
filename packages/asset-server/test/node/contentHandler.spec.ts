// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CONTENT_TICKET_HEADER,
  ContentRefs,
  contentRefUrl
} from "#src/index.ts";
import {
  createContentHandler,
  type ContentHandlerOptions
} from "#src/node/contentHandler.ts";
import {
  PASSED_ON_STATUS,
  serveHandler
} from "../helpers/httpServer.ts";
import { LARGE_CONTENT } from "../helpers/live/contentRefs.ts";

async function serveContent(
  options: ContentHandlerOptions = {},
  compress = true
) {
  const refs = new ContentRefs();
  const { hash, ticket } = await refs.issue("room", LARGE_CONTENT, { compress });
  const server = await serveHandler(createContentHandler(refs, options));

  return Object.assign(server, {
    request: (
      headers: Record<string, string> = {},
      init: RequestInit = {}
    ) => fetch(new URL(contentRefUrl(hash), server.origin), {
      ...init,
      headers: {
        [CONTENT_TICKET_HEADER]: ticket,
        ...headers
      }
    })
  });
}

describe("createContentHandler", () => {
  test("serves immutable bytes only to the ticket of the open room", async() => {
    await using server = await serveContent();

    const served = await server.request();
    assert.strictEqual(served.status, 200);
    assert.strictEqual(served.headers.get("cache-control"), "private, max-age=31536000, immutable");
    assert.deepEqual(new Uint8Array(await served.arrayBuffer()), LARGE_CONTENT);

    for (const ticket of ["forged", ""]) {
      const refused = await server.request({ [CONTENT_TICKET_HEADER]: ticket });
      assert.strictEqual(refused.status, 404);
      assert.strictEqual(refused.headers.get("cache-control"), "no-store");
    }
    assert.strictEqual((await server.request({}, { method: "POST" })).status, 405);
    assert.strictEqual((await fetch(server.origin)).status, PASSED_ON_STATUS);
  });

  const encodings: [
    name: string,
    accept: string,
    encoding: string | null,
    options?: { compression?: boolean; compress?: boolean; }
  ][] = [
    ["brotli when the request accepts it", "gzip, br", "br"],
    ["gzip when the request refuses brotli", "br;q=0, gzip", "gzip"],
    ["gzip when the request prefers it", "br;q=0.5, gzip", "gzip"],
    ["raw bytes when the request accepts no encoding", "identity", null],
    ["raw bytes by default", "gzip, br", null, { compression: undefined }],
    ["raw bytes when the kind does not compress", "gzip, br", null, { compress: false }]
  ];
  for (const [name, accept, encoding, options] of encodings) {
    test(`sends ${name}`, async() => {
      const { compression, compress } = { compression: true, compress: true, ...options };
      await using server = await serveContent({ compression }, compress);

      const served = await server.request({ "accept-encoding": accept });

      assert.strictEqual(served.headers.get("content-encoding"), encoding);
      assert.deepEqual(new Uint8Array(await served.arrayBuffer()), LARGE_CONTENT);
    });
  }
});
