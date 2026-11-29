// Import Node.js Dependencies
import net from "node:net";

// Import Internal Dependencies
import { ServerAddressError } from "./errors/ServerAddressError.ts";

// CONSTANTS
const kProtocols = new Set(["http:", "https:"]);
const kLoopbackNames = new Set(["localhost", "[::1]"]);

export class ServerAddress {
  static parse(
    text: string
  ): ServerAddress {
    const trimmed = text.trim();
    if (!URL.canParse(trimmed)) {
      throw new ServerAddressError(`"${trimmed}" is not a URL.`);
    }

    const url = new URL(trimmed);
    if (!kProtocols.has(url.protocol)) {
      throw new ServerAddressError("A server URL starts with http:// or https://.");
    }
    if (url.username !== "" || url.password !== "") {
      throw new ServerAddressError("A server URL holds no user name or password.");
    }
    if (url.search !== "" || url.hash !== "") {
      throw new ServerAddressError("A server URL holds no query or fragment.");
    }
    if (url.protocol === "http:" && !isLoopback(url.hostname)) {
      throw new ServerAddressError(
        "Only a server on this machine may use http://: use https://."
      );
    }
    if (!url.pathname.endsWith("/")) {
      url.pathname = `${url.pathname}/`;
    }

    return new ServerAddress(url);
  }

  readonly href: string;
  readonly origin: string;

  private constructor(
    url: URL
  ) {
    this.href = url.href;
    this.origin = url.origin;
  }

  toURL(): URL {
    return new URL(this.href);
  }
}

function isLoopback(
  hostname: string
): boolean {
  return kLoopbackNames.has(hostname) ||
    (net.isIPv4(hostname) && hostname.startsWith("127."));
}
