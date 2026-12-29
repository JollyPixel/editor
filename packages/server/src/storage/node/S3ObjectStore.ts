// Import Third-party Dependencies
import type { ObjectStore } from "@jolly-pixel/asset-source";
import type { S3Client } from "@platformatic/fast-s3";

// CONSTANTS
const kConflictAttempts = 3;

export class S3ObjectStore implements ObjectStore {
  #client: S3Client;
  #bucket: string;

  constructor(
    client: S3Client,
    bucket: string
  ) {
    this.#client = client;
    this.#bucket = bucket;
  }

  async get(
    key: string
  ): Promise<Uint8Array | null> {
    try {
      const { Body } = await this.#client.getObject(this.#object(key));

      return Body === undefined ? new Uint8Array() : await Body.bytes();
    }
    catch (error: any) {
      if (error.name === "NoSuchKey") {
        return null;
      }

      throw error;
    }
  }

  async has(
    key: string
  ): Promise<boolean> {
    try {
      await this.#client.headObject(this.#object(key));

      return true;
    }
    catch (error: any) {
      if (httpStatus(error) === 404) {
        return false;
      }

      throw error;
    }
  }

  async put(
    key: string,
    data: Uint8Array
  ): Promise<void> {
    await this.#client.putObject({
      ...this.#object(key),
      Body: data
    });
  }

  async putIfAbsent(
    key: string,
    data: Uint8Array
  ): Promise<boolean> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.#client.putObject({
          ...this.#object(key),
          Body: data,
          IfNoneMatch: "*"
        });

        return true;
      }
      catch (error: any) {
        const status = httpStatus(error);
        if (status === 412) {
          return false;
        }
        if (status !== 409 || attempt === kConflictAttempts) {
          throw error;
        }
      }
    }
  }

  async delete(
    key: string
  ): Promise<void> {
    await this.#client.deleteObject(this.#object(key));
  }

  async* list(
    prefix: string
  ): AsyncIterableIterator<string> {
    const pages = this.#client.paginateListObjectsV2({
      Bucket: this.#bucket,
      Prefix: prefix
    });
    for await (const page of pages) {
      if (page.IsTruncated === true && !page.NextContinuationToken) {
        throw new Error(
          `The listing of "${prefix}" in the bucket "${this.#bucket}" is incomplete`
        );
      }
      for (const { Key } of page.Contents ?? []) {
        if (Key !== undefined) {
          yield Key;
        }
      }
    }
  }

  #object(
    key: string
  ): { Bucket: string; Key: string; } {
    return {
      Bucket: this.#bucket,
      Key: key
    };
  }
}

function httpStatus(
  error: any
): number | undefined {
  return error.$metadata?.httpStatusCode;
}
