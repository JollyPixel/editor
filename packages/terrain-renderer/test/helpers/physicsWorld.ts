// Import Third-party Dependencies
import type {
  BodyDesc,
  ColliderDesc,
  PhysicsBody,
  PhysicsWorld
} from "@jolly-pixel/physics";

interface FakeBody {
  desc: BodyDesc;
  colliders: ColliderDesc[];
}

export function fakePhysicsWorld() {
  const bodies = new Set<FakeBody>();
  const world = {
    createBody: (desc: BodyDesc) => {
      const body: FakeBody = { desc, colliders: [] };
      bodies.add(body);

      return {
        attach: (collider: ColliderDesc) => body.colliders.push(collider),
        remove: () => bodies.delete(body)
      } as unknown as PhysicsBody;
    }
  } satisfies Pick<PhysicsWorld, "createBody">;

  return {
    world,
    columns: () => Array.from(bodies, ({ desc }) => desc.position?.x),
    bodies
  };
}
