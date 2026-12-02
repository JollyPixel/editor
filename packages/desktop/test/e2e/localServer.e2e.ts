// Import Node.js Dependencies
import { spawnSync } from "node:child_process";

// Import Third-party Dependencies
import {
  expect,
  test
} from "@playwright/test";
import {
  ElectronSession,
  treeRow
} from "@jolly-pixel/e2e";
import {
  INSTALLED_GOLEM_KEY,
  type InstalledGolem
} from "@jolly-pixel/studio/src/golem/InstalledGolem.ts";

// Import Internal Dependencies
import {
  openLocalStudio,
  packagedApp,
  seedProject
} from "./packagedApp.ts";

test("the packaged app creates the owner and opens a listed project signed in", async() => {
  await using session = await ElectronSession.launch({
    executablePath: packagedApp(),
    seed: (userData) => seedProject(userData, "castle", {
      "hello.ts": "export const hello = 1;\n"
    })
  });
  const studio = await openLocalStudio(session);

  await expect(studio).toHaveTitle("JollyPixel Projects");
  await studio.goto(new URL("/p/castle/", studio.url()).href);

  await expect(treeRow(studio, "hello.ts")).toBeVisible();
  await expect(studio.getByRole("dialog")).toHaveCount(0);
});

test("the desktop gives the studio a launcher that runs the bundled golem", async() => {
  await using session = await ElectronSession.launch({
    executablePath: packagedApp()
  });
  const studio = await openLocalStudio(session);

  const commandLine = await studio.evaluate(
    (key) => (Reflect.get(window, key) as InstalledGolem).commandLine(),
    INSTALLED_GOLEM_KEY
  );
  const { status, stderr } = spawnSync(`${commandLine} --help`, {
    shell: true,
    encoding: "utf8"
  });

  expect(status, stderr).toBe(0);
  expect(stderr).toContain("Usage: jolly-golem <command>");
});
