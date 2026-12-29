// Import Node.js Dependencies
import http from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";

// Import Third-party Dependencies
import { S3Client } from "@platformatic/fast-s3";

// CONSTANTS
export const BUCKET = "assets";
const kPageSize = 2;

interface StoredObject {
  body: Buffer;
  metadata: http.OutgoingHttpHeaders;
}

interface S3Failure {
  status: number;
  code: string;
}

export class S3Service implements AsyncDisposable {
  static async listen(): Promise<S3Service> {
    const service = new S3Service();
    await new Promise<void>((resolve) => {
      service.#server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = service.#server.address() as AddressInfo;
    service.client = new S3Client({
      endpoint: `http://127.0.0.1:${port}`,
      forcePathStyle: true,
      region: "us-east-1",
      credentials: {
        accessKeyId: "key",
        secretAccessKey: "secret"
      },
      maxAttempts: 1
    });

    return service;
  }

  readonly objects = new Map<string, StoredObject>();
  readonly failures: S3Failure[] = [];
  losesPages = false;
  refuses: RegExp | null = null;
  client!: S3Client;

  #server = http.createServer((request, response) => {
    void this.#answer(request, response);
  });

  async [Symbol.asyncDispose](): Promise<void> {
    await this.client.close();
    this.#server.closeAllConnections();
    await new Promise((resolve) => {
      this.#server.close(resolve);
    });
  }

  async #answer(
    request: http.IncomingMessage,
    response: http.ServerResponse
  ): Promise<void> {
    const url = new URL(request.url ?? "/", "http://localhost");
    const key = decodeURIComponent(url.pathname.slice(`/${BUCKET}/`.length));
    const body = await buffer(request);
    const failure = this.refuses?.test(`${request.method} ${key}`) ?
      { status: 503, code: "ServiceUnavailable" } :
      this.failures.shift();
    if (failure !== undefined) {
      fail(request, response, failure);

      return;
    }

    const held = this.objects.get(key);
    if (url.searchParams.get("list-type") === "2") {
      response.end(this.#page(url.searchParams));
    }
    else if (request.method === "PUT") {
      if (request.headers["if-none-match"] === "*" && held !== undefined) {
        fail(request, response, { status: 412, code: "PreconditionFailed" });

        return;
      }
      this.objects.set(key, {
        body,
        metadata: Object.fromEntries(
          Object.entries(request.headers).filter(([name]) => name.startsWith("x-amz-meta-"))
        )
      });
      response.end();
    }
    else if (url.searchParams.has("delete")) {
      for (const [, deleted] of body.toString().matchAll(/<Key>(.*?)<\/Key>/g)) {
        this.objects.delete(deleted);
      }
      response.end("<DeleteResult></DeleteResult>");
    }
    else if (key === "") {
      response.end();
    }
    else if (request.method === "DELETE") {
      this.objects.delete(key);
      response.writeHead(204).end();
    }
    else if (held === undefined) {
      fail(request, response, { status: 404, code: "NoSuchKey" });
    }
    else {
      const [, start, end] = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "") ?? [];
      const part = start === undefined ?
        held.body :
        held.body.subarray(Number(start), end === "" ? undefined : Number(end) + 1);
      response.writeHead(start === undefined ? 200 : 206, {
        ...held.metadata,
        "content-length": part.byteLength,
        ...start !== undefined && {
          "content-range": `bytes ${start}-${Number(start) + part.byteLength - 1}/${held.body.byteLength}`
        }
      });
      response.end(request.method === "HEAD" ? undefined : part);
    }
  }

  #page(
    query: URLSearchParams
  ): string {
    const prefix = query.get("prefix") ?? "";
    const start = Number(query.get("continuation-token") ?? 0);
    const keys = [...this.objects.keys()]
      .filter((key) => key.startsWith(prefix))
      .sort();
    const end = start + kPageSize;
    const truncated = end < keys.length;

    return [
      "<?xml version=\"1.0\" encoding=\"UTF-8\"?><ListBucketResult>",
      `<IsTruncated>${truncated}</IsTruncated>`,
      truncated && !this.losesPages ?
        `<NextContinuationToken>${end}</NextContinuationToken>` :
        "",
      ...keys.slice(start, end).map(
        (key) => [
          `<Contents><Key>${key.replaceAll("&", "&amp;")}</Key>`,
          `<Size>${this.objects.get(key)?.body.byteLength}</Size>`,
          "<LastModified>2026-01-01T00:00:00.000Z</LastModified></Contents>"
        ].join("")
      ),
      "</ListBucketResult>"
    ].join("");
  }
}

function fail(
  request: http.IncomingMessage,
  response: http.ServerResponse,
  { status, code }: S3Failure
): void {
  response.writeHead(status, { "content-type": "application/xml" });
  response.end(request.method === "HEAD" ?
    undefined :
    `<Error><Code>${code}</Code><Message>${code}</Message></Error>`);
}
