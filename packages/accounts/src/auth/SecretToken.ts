// Import Node.js Dependencies
import {
  createHash,
  randomBytes
} from "node:crypto";

// CONSTANTS
const kTokenBytes = 32;
const kTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export class SecretToken {
  static mint(): SecretToken {
    return new SecretToken(
      randomBytes(kTokenBytes).toString("base64url")
    );
  }

  static parse(
    value: string
  ): SecretToken | null {
    return kTokenPattern.test(value)
      ? new SecretToken(value)
      : null;
  }

  readonly value: string;

  private constructor(
    value: string
  ) {
    this.value = value;
  }

  get digest(): Buffer {
    return createHash("sha256")
      .update(this.value)
      .digest();
  }
}
