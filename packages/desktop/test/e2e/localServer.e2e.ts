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
const kPassword = "correct horse battery staple";

test("the packaged app creates the owner and opens a listed project signed in", async() => {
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
  const ownerForm = connections.getByRole("form", { name: "Create the owner" });
  await ownerForm.getByLabel("Username").fill("owner");
  await ownerForm.getByLabel("Password", { exact: true }).fill(kPassword);
  await ownerForm.getByLabel("Confirm password").fill(kPassword);
  await ownerForm.getByRole("button", { name: "Create owner" }).click();
  await expect(ownerForm).toBeHidden();
  await localServer.getByRole("button", { name: "Open" }).click();

  const studio = await session.window((page) => page.url().startsWith("http://127.0.0.1:"));
  await expect(studio).toHaveTitle("JollyPixel Projects");
  await studio.goto(new URL("/p/castle/", studio.url()).href);

  await expect(treeRow(studio, "hello.ts")).toBeVisible();
  await expect(studio.getByRole("dialog")).toHaveCount(0);
});
