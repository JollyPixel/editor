// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SearchQuery } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  DocsLibrary,
  type DocsPage,
  type DocsPlace
} from "../../../src/shell/docs/DocsLibrary.ts";

// CONSTANTS
const kActor = "ecs/docs/actor/actor.md";
const kCamera = "backend.three/docs/components/camera.md";
const kLibrary = new DocsLibrary([
  {
    label: "ECS",
    pages: [page("ecs/README.md", "Introduction")],
    sections: [
      {
        label: "Core",
        pages: [
          page(kActor, "Actor"),
          page("ecs/docs/systems/renderer.md", "Renderer")
        ]
      }
    ]
  },
  {
    label: "Backend Three",
    pages: [page("backend.three/README.md", "Introduction")],
    sections: [
      {
        label: "Components",
        pages: [
          page(kCamera, "Camera"),
          page("backend.three/docs/components/controls.md", "Camera3DControls")
        ]
      }
    ]
  },
  {
    label: "Empty",
    pages: [],
    sections: []
  },
  {
    label: "Physics",
    pages: [],
    sections: [
      {
        label: "Guides",
        pages: [page("physics/docs/guides/setup.md", "Setup")]
      }
    ]
  }
]);

function page(
  id: string,
  title: string
): DocsPage {
  return {
    id,
    title,
    load: async() => ""
  };
}

function titles(
  places: Iterable<DocsPlace>
): string[] {
  return Array.from(places, (place) => `${place.book.label}: ${place.page.title}`);
}

describe("DocsLibrary", () => {
  test("resolves a link of a page to another page, or tells it is external or missing", () => {
    for (const [from, href, expected] of [
      [kActor, "../systems/renderer.md", "ecs/docs/systems/renderer.md"],
      [kActor, "./actor.md?raw", kActor],
      ["backend.three/README.md", "./docs/components/camera.md#next", kCamera],
      [kCamera, "../../../ecs/README.md", "ecs/README.md"],
      [kCamera, "../../../loop/docs/gameloop.md", "missing"],
      ["ecs/README.md", "https://example.com/ecs/README.md", "external"],
      ["ecs/README.md", "./docs/%E0%A4%A.md", "missing"]
    ]) {
      const source = kLibrary.find(from);
      assert.ok(source);
      const target = kLibrary.link(source.page, href);

      assert.equal(typeof target === "string" ? target : target.id, expected, href);
    }
  });

  test("find gives the book and section holding a page", () => {
    const place = kLibrary.find(kCamera);

    assert.deepEqual(
      [place?.book.label, place?.section?.label],
      ["Backend Three", "Components"]
    );
    assert.equal(kLibrary.find("ecs/README.md")?.section, undefined);
  });

  test("openings give each book holding a page at its first page", () => {
    assert.deepEqual(titles(kLibrary.openings), [
      "ECS: Introduction",
      "Backend Three: Introduction",
      "Physics: Setup"
    ]);
  });

  test("search matches page titles across every book", () => {
    for (const [text, expected] of [
      ["camera", ["Backend Three: Camera", "Backend Three: Camera3DControls"]],
      ["introduction", ["ECS: Introduction", "Backend Three: Introduction"]]
    ] as const) {
      assert.deepEqual(titles(kLibrary.search(new SearchQuery(text))), expected);
    }
  });
});
