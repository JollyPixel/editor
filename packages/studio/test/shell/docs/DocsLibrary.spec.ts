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
  type DocsPage
} from "../../../src/shell/docs/DocsLibrary.ts";

// CONSTANTS
const kIds = [
  "ecs/README.md",
  "ecs/docs/actor/actor.md",
  "ecs/docs/systems/renderer.md",
  "backend.three/README.md",
  "backend.three/docs/guides/hello-world.md"
];
const kLibrary = new DocsLibrary([
  {
    label: "ECS",
    pages: kIds.map((id) => page(id, id)),
    sections: []
  }
]);

function page(
  id: string,
  title: string
): DocsPage {
  return {
    id,
    title,
    load: () => Promise.resolve("")
  };
}

function link(
  from: string,
  href: string
): string {
  const source = kLibrary.find(from);
  assert.ok(source !== undefined);
  const target = kLibrary.link(source.page, href);

  return typeof target === "string" ? target : target.id;
}

describe("DocsLibrary.link", () => {
  const cases: [from: string, href: string, expected: string][] = [
    ["ecs/docs/actor/actor.md", "../systems/renderer.md", "ecs/docs/systems/renderer.md"],
    ["ecs/docs/actor/actor.md", "./actor.md?raw", "ecs/docs/actor/actor.md"],
    [
      "backend.three/README.md",
      "./docs/guides/hello-world.md#next",
      "backend.three/docs/guides/hello-world.md"
    ],
    [
      "backend.three/docs/guides/hello-world.md",
      "../../../ecs/README.md",
      "ecs/README.md"
    ],
    [
      "backend.three/docs/guides/hello-world.md",
      "../../../loop/docs/gameloop.md",
      "missing"
    ],
    ["ecs/README.md", "https://example.com/ecs/README.md", "external"],
    ["ecs/README.md", "./docs/%E0%A4%A.md", "missing"]
  ];

  for (const [from, href, expected] of cases) {
    test(`resolves "${href}" from ${from}`, () => {
      assert.equal(link(from, href), expected);
    });
  }
});

describe("DocsLibrary books", () => {
  const ecsIntro = page("ecs/README.md", "Introduction");
  const world = page("ecs/docs/systems/world.md", "World");
  const threeIntro = page("backend.three/README.md", "Introduction");
  const camera = page("backend.three/docs/components/camera.md", "Camera");
  const controls = page(
    "backend.three/docs/components/camera-3d-controls.md",
    "Camera3DControls"
  );
  const setup = page("physics/docs/guides/setup.md", "Setup");
  const ecs = {
    label: "ECS",
    pages: [ecsIntro],
    sections: [
      {
        label: "Systems",
        pages: [world]
      }
    ]
  };
  const components = {
    label: "Components",
    pages: [camera, controls]
  };
  const three = {
    label: "Backend Three",
    pages: [threeIntro],
    sections: [components]
  };
  const empty = {
    label: "Empty",
    pages: [],
    sections: []
  };
  const physics = {
    label: "Physics",
    pages: [],
    sections: [
      {
        label: "Guides",
        pages: [setup]
      }
    ]
  };
  const library = new DocsLibrary([ecs, three, empty, physics]);

  test("find gives the book and section holding a page", () => {
    const place = library.find(camera.id);

    assert.equal(place?.book, three);
    assert.equal(place?.section, components);
    assert.equal(library.find(ecsIntro.id)?.section, undefined);
  });

  test("openings give each book holding a page at its first page", () => {
    assert.deepEqual(
      library.openings.map((place) => `${place.book.label}: ${place.page.title}`),
      [
        "ECS: Introduction",
        "Backend Three: Introduction",
        "Physics: Setup"
      ]
    );
  });

  function titles(
    text: string
  ): string[] {
    return library
      .search(new SearchQuery(text))
      .map((place) => `${place.book.label}: ${place.page.title}`);
  }

  test("search matches page titles across every book", () => {
    assert.deepEqual(titles("camera"), [
      "Backend Three: Camera",
      "Backend Three: Camera3DControls"
    ]);
    assert.deepEqual(titles("introduction"), [
      "ECS: Introduction",
      "Backend Three: Introduction"
    ]);
  });
});
