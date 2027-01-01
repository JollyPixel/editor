# Logging

The server writes one JSON object per line to stdout, in the format of
[pino](https://getpino.io). It can also send each line to another destination,
such as Grafana Loki, a file or an OpenTelemetry collector.

## Environment variables

- `JOLLY_LOG_LEVEL`: `trace`, `debug`, `info`, `warn`, `error`, `fatal` or
  `silent`. `info` by default. `debug` adds a line for each socket message.
- `JOLLY_LOG_TRANSPORT`: the [pino transport](https://getpino.io/#/docs/transports)
  that forwards the lines, none by default. It is the name of a package, the path
  of a module, or `pino/file`, which pino ships.
- `JOLLY_LOG_TRANSPORT_OPTIONS`: the options of the transport, as a JSON object.

Names and relative paths resolve against `packages/studio/`, and a relative path
starts with a dot. The server depends on no transport package: install the one you
use, and give its absolute path when it lives elsewhere.

```ini
JOLLY_LOG_TRANSPORT=pino-loki
JOLLY_LOG_TRANSPORT_OPTIONS='{"host":"https://loki.example.com","labels":{"app":"studio"}}'
```

## Write a transport

A transport is a module whose default export takes the options and returns a
writable stream. It can be TypeScript, and reads the environment like the server
does, which suits secrets:

```ts
import { Writable } from "node:stream";

export default function forward(options: { url: string; }): Writable {
  return new Writable({
    write(chunk: Buffer, _encoding, done) {
      fetch(options.url, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.LOG_TOKEN}` },
        body: chunk
      }).then(() => done(), (error) => {
        console.error(error);
        done();
      });
    }
  });
}
```

- It runs in its own thread. A chunk holds one or more whole lines.
- To send the lines to several destinations, do it from one transport.
- An error it gives to `done`, or throws, stops the forwarding until the server
  restarts. Handle the failures it can outlive, as above.

## What to expect

- Stdout keeps every line, whatever happens to the transport.
- The server refuses to start when it cannot find the transport. When the transport
  fails later, it logs `log forwarding stopped` and carries on.
- A server that closes normally first hands its last lines to the transport. One
  that is killed loses the lines the transport still held.
- Retries are up to the transport. `pino-loki` has none: it drops the lines it
  could not send.
- Lines about a project carry its folder name as `project` and its id as
  `projectId`. In Loki, keep `room` and `clientId` out of the labels: they take too
  many values.
- Fields named `password`, `masterPassword`, `secret`, `token`, `authorization` or
  `cookie` are redacted, at the top of a line or one level down.
- Refused connections log the address of the client, which a transport forwards too.

## Embedding

`JollyServer` and `ServerBackend` take any `Logger` of `@jolly-pixel/network` as
`backend.logger` and `logger`. `ServerLog` makes one from the options above:

```ts
import { ServerLog } from "@jolly-pixel/server/node";

await using log = new ServerLog({
  level: "warn",
  transport: {
    target: "./forward.ts",
    options: { url: "https://logs.example.com" }
  },
  base: import.meta.dirname
});
```

- Dispose it after the server, to deliver the last lines.
- `ServerSettings.openLog(base)` makes it from the environment variables.
