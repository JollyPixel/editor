// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { Points, PointsDefinition } from "../../src/index.ts";
import { HeadlessWorld } from "../../src/systems/HeadlessWorld.ts";

test("points are copied offsets, independent of movement and other readers", () => {
  const actor = new HeadlessWorld().createActor("Platform");
  const position = { x: 9, y: 0, z: 0 };
  const points = actor.addComponentAndGet(Points, {
    points: [{ name: "End", position }]
  });
  assert.equal(actor.findComponent("Points"), points);
  position.x = 0;
  actor.transform.local.position = { x: 5, y: 2, z: 3 };
  const end = points.get("End");
  assert.ok(end);
  assert.equal(end.x, 9);
  end.x = -1;
  const [entry] = points.entries();
  entry.position.x = 3;
  assert.equal(points.get("End")?.x, 9);
  assert.equal(points.get("Missing"), null);
});

test("normalizes names and coordinates and round trips point order", () => {
  const definition = new PointsDefinition();
  const data = definition.parse({
    points: [
      null,
      { name: " Dock ", position: { x: 4, y: "invalid" } },
      { name: "Dock" },
      { name: " " }
    ]
  });
  assert.deepEqual(data.points.map(({ name }) => name), ["Dock", "Dock 2", "Point"]);
  assert.deepEqual(data.points[0].position, { x: 4, y: 0, z: 0 });
  const actor = new HeadlessWorld().createActor("Platform");
  const component = definition.create(actor, data);
  assert.ok(definition.owns(component));
  assert.deepEqual(definition.capture(component), data);

  class Route extends Points {}
  assert.equal(definition.owns(new Route(actor, data)), false);
});

test("a duplicate never takes the name another point was given", () => {
  const { points } = new PointsDefinition().parse({
    points: ["Dock", "Dock", "Dock 2", "Dock"].map((name, x) => {
      return { name, position: { x } };
    })
  });

  assert.deepEqual(
    points.map(({ name, position }) => [name, position.x]),
    [["Dock", 0], ["Dock 3", 1], ["Dock 2", 2], ["Dock 4", 3]]
  );
});
