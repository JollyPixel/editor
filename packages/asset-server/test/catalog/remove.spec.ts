// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CatalogRejectedError } from "#src/client/index.ts";
import {
  assetProject,
  type AssetProject
} from "../helpers/project.ts";

async function linkedAssets(
  project: AssetProject
): Promise<{ target: string; link: string; }> {
  const { assetId: target } = await project.create("textures/grass.png", "grass");

  return {
    target,
    link: await project.link("a.link", target)
  };
}

describe("catalog delete protection", () => {
  test("refuses a delete while another asset references the target, unless forced", async() => {
    await using project = await assetProject();
    const { target } = await linkedAssets(project);
    const catalog = await project.connect();

    await assert.rejects(catalog.remove(target), (error) => {
      assert.ok(error instanceof CatalogRejectedError);
      assert.match(error.message, /still referenced by "a\.link"/);

      return true;
    });
    assert.ok(project.backend.catalog.record(target));
    assert.ok(catalog.record(target));

    await catalog.remove(target, { force: true });
    assert.strictEqual(project.backend.catalog.record(target), undefined);
  });

  test("deletes freely once the last dependent is gone", async() => {
    await using project = await assetProject();
    const { target, link } = await linkedAssets(project);
    const catalog = await project.connect();

    await catalog.remove(link);
    await catalog.remove(target);

    assert.strictEqual(project.backend.catalog.size, 0);
  });

  test("lets the backend opt out of the protection", async() => {
    await using project = await assetProject({
      catalog: {
        deleteProtection: false
      }
    });
    const { target } = await linkedAssets(project);

    await (await project.connect()).remove(target);

    assert.strictEqual(project.backend.catalog.record(target), undefined);
  });
});
