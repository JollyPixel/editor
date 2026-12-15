// Import Third-party Dependencies
import { pixelAt } from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  test,
  expect
} from "./fixtures.ts";
import {
  GameSeed,
  OfflineGameSeed,
  PlayerWindow,
  type SeedActor
} from "./support/game.ts";

// CONSTANTS
const kTerrainTimeout = 30_000;
const kPing = `import { Behavior } from "@jolly-pixel/ecs";
import { pong } from "./pong";

export function ping(): string {
  return "ping";
}

export class Ping extends Behavior {
  awake(): void {
    document.title = \`\${ping()} \${pong()}\`;
  }
}
`;
const kPong = `import { ping } from "./ping.js";

export function pong(): string {
  return \`pong after \${ping()}\`;
}
`;

const kGroundProbe = `import { Behavior } from "@jolly-pixel/ecs";
import { PhysicsSystem } from "@jolly-pixel/physics/ecs";

export class GroundProbe extends Behavior {
  update(): void {
    const hit = PhysicsSystem.require(this.actor.world).castRay({
      origin: { x: 32, y: 10, z: 32 },
      direction: { x: 0, y: -1, z: 0 },
      maxDistance: 100
    });
    if (hit !== null) {
      document.title = \`\${hit.actor?.name} at \${hit.distance.toFixed(1)} m\`;
    }
  }
}
`;

function terrainActors(
  terrainId: string
): SeedActor[] {
  const scale = { x: 1, y: 1, z: 1 };

  return [
    {
      name: "Camera",
      component: {
        type: "Camera",
        data: {
          projectionMode: "perspective"
        }
      },
      transform: {
        position: { x: 32, y: 25, z: 90 },
        rotation: { x: -25, y: 0, z: 0 },
        scale
      }
    },
    {
      name: "Sun",
      component: {
        type: "Light",
        data: {
          kind: "directional",
          castShadow: true
        }
      },
      transform: {
        position: { x: 0, y: 10, z: 0 },
        rotation: { x: -50, y: 30, z: 0 },
        scale
      }
    },
    {
      name: "Island",
      component: {
        type: "Terrain",
        data: {
          castShadow: true,
          receiveShadow: true,
          collision: true
        },
        assets: {
          terrain: {
            id: terrainId,
            kind: "terrain"
          }
        }
      }
    }
  ];
}

test("plays a scene whose terrain is drawn and carries a physics ray", async({
  account,
  page,
  baseURL
}) => {
  test.slow();
  await page.setViewportSize({
    width: 320,
    height: 180
  });
  using seed = await GameSeed.connect(page.request, baseURL ?? "");
  const terrain = await seed.createDefault(`${account}/island.terrain.json`);
  const probe = await seed.create(`${account}/probe.ts`, kGroundProbe);
  const scene = await seed.createScene(
    `${account}/island.scene.json`,
    {
      scriptId: probe,
      behavior: "GroundProbe"
    },
    terrainActors(terrain)
  );
  const player = new PlayerWindow(page);

  await player.play(scene);

  await expect(page).toHaveTitle("Island at 10.0 m", { timeout: kTerrainTimeout });
  await expect(player.error).toBeHidden();
  await expect.poll(async() => {
    const { green, blue } = await pixelAt(page, { x: 160, y: 120 });

    return green - blue;
  }, { timeout: kTerrainTimeout }).toBeGreaterThan(8);
});

test("plays a scene whose scripts import each other by value", async({
  account,
  page,
  baseURL
}) => {
  using seed = await GameSeed.connect(page.request, baseURL ?? "");
  const ping = await seed.create(`${account}/scripts/ping.ts`, kPing);
  await seed.create(`${account}/scripts/pong.ts`, kPong);
  const scene = await seed.createScene(`${account}/arena.scene.json`, {
    scriptId: ping,
    behavior: "Ping"
  });
  const player = new PlayerWindow(page);

  await player.play(scene);

  await expect(page).toHaveTitle("ping pong after ping");
  await expect(player.error).toBeHidden();
});

test("plays an offline scene whose scripts the studio builds in the browser", async({
  studio,
  page
}) => {
  await studio.openOffline();
  const seed = new OfflineGameSeed(page);
  const ping = await seed.create("scripts/ping.ts", kPing);
  await seed.create("scripts/pong.ts", kPong);
  const scene = await seed.createScene("arena.scene.json", {
    scriptId: ping,
    behavior: "Ping"
  });
  const game = await page.context().newPage();
  const player = new PlayerWindow(game);

  await player.play(scene, { offline: "studio" });

  await expect(game).toHaveTitle("ping pong after ping");
  await expect(player.error).toBeHidden();
});
