// Import Third-party Dependencies
import {
  expect,
  test
} from "@playwright/test";
import {
  ElectronSession,
  treeRow
} from "@jolly-pixel/e2e";

// Import Internal Dependencies
import {
  packagedApp,
  seedProject
} from "./packagedApp.ts";

// CONSTANTS
const kServerStartMs = 30_000;

test("the packaged app serves a listed project from its local server", async() => {
  await using session = await ElectronSession.launch({
    executablePath: packagedApp(),
    seed: (userData) => seedProject(userData, "castle", {
      "hello.ts": "export const hello = 1;\n"
    })
  });
  const connections = await session.window((page) => page.url().startsWith("file:"));
  const localServer = connections.getByRole("region", { name: "Local server" });

  await localServer.getByRole("button", { name: "Start" }).click();
  await expect(localServer.getByRole("status")).toHaveText("Running", { timeout: kServerStartMs });
  await localServer.getByRole("button", { name: "Open" }).click();

  const studio = await session.window((page) => page.url().startsWith("http://127.0.0.1:"));
  await expect(studio).toHaveTitle("JollyPixel Projects");
  await studio.goto(new URL("/p/castle/", studio.url()).href);
  await studio.getByRole("button", { name: "Create an account", exact: true }).click();
  await studio.getByLabel("Username").fill("owner");
  await studio.getByLabel("Password").fill("correct horse battery staple");
  await studio.getByRole("button", { name: "Create account", exact: true }).click();

  await expect(treeRow(studio, "hello.ts")).toBeVisible();
});
