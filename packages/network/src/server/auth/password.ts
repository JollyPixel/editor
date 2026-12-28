// Import Node.js Dependencies
import {
  randomBytes,
  scrypt,
  timingSafeEqual
} from "node:crypto";

// CONSTANTS
const kSaltLength = 16;
const kDerivedKeyLength = 32;
const kScryptCosts: Record<PasswordHashing, number> = {
  production: 32_768,
  weak: 16
};
const kScryptOptions = {
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024
};

export type PasswordHashing = "production" | "weak";

export interface PasswordHash {
  digest: Buffer;
  salt: Buffer;
}

let hashing: PasswordHashing = "production";

export function setPasswordHashing(
  strength: PasswordHashing
): void {
  hashing = strength;
}

function computeDigest(
  value: string,
  salt: Buffer
): Promise<Buffer> {
  const {
    promise,
    resolve,
    reject
  } = Promise.withResolvers<Buffer>();

  scrypt(
    value,
    salt,
    kDerivedKeyLength,
    {
      ...kScryptOptions,
      N: kScryptCosts[hashing]
    },
    (error, digest) => {
      if (error) {
        reject(error);

        return;
      }

      resolve(digest);
    }
  );

  return promise;
}

export async function hashPassword(
  password: string
): Promise<PasswordHash> {
  const salt = randomBytes(kSaltLength);
  const digest = await computeDigest(
    password,
    salt
  );

  return {
    digest,
    salt
  };
}

export async function verifyPassword(
  password: string,
  hash: PasswordHash
): Promise<boolean> {
  const digest = await computeDigest(
    password,
    hash.salt
  );

  return timingSafeEqual(
    digest,
    hash.digest
  );
}
