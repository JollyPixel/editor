// Import Internal Dependencies
import { S3ProjectStorage } from "#src/storage/node/S3ProjectStorage.ts";
import {
  BUCKET,
  S3Service
} from "./S3Service.ts";

export class S3Storage implements AsyncDisposable {
  static async open(): Promise<S3Storage> {
    return new S3Storage(await S3Service.listen());
  }

  readonly service: S3Service;
  readonly projects: S3ProjectStorage;

  constructor(
    service: S3Service
  ) {
    this.service = service;
    this.projects = new S3ProjectStorage(service.client, { bucket: BUCKET });
  }

  projectIds(): string[] {
    const ids = [...this.service.objects.keys()]
      .filter((key) => key.startsWith("projects/"))
      .map((key) => key.split("/")[1]);

    return [...new Set(ids)];
  }

  async recorded(): Promise<[slug: string, archived: boolean][]> {
    const { readable } = await this.projects.records();

    return readable.map(({ slug, archived }) => [slug, archived]);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.service[Symbol.asyncDispose]();
  }
}
