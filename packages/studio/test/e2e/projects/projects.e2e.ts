// Import Third-party Dependencies
import { PROJECT_URL_PATH } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  test,
  expect
} from "../fixtures.ts";
import {
  confirmPassword,
  registerAccount,
  signInAccount,
  uniqueUsername
} from "../support/account.ts";
import { MAP } from "../support/assets.ts";
import { PlayerWindow } from "../support/game.ts";
import { ProjectsPage } from "../support/projects.ts";
import { StudioShell } from "../support/studio.ts";
import { SEEDED_PROJECTS } from "./seededProjects.ts";

// CONSTANTS
const kOwner = uniqueUsername();
const kCastle = `/p/${SEEDED_PROJECTS.castle}`;
const kForest = `/p/${SEEDED_PROJECTS.forest}`;
const kGarden = `/p/${SEEDED_PROJECTS.garden}`;

test.describe.configure({ mode: "serial" });

test("the first account claims the server, then sees every project, marked when it cannot open", async({
  page
}) => {
  const projects = new ProjectsPage(page);
  await projects.goto();

  await projects.claim(kOwner);

  await expect(projects.header).toContainText(kOwner);
  await expect(projects.header).toContainText("Server owner");
  await expect(projects.row(SEEDED_PROJECTS.castle)).toContainText("Admin");
  await expect(projects.row(SEEDED_PROJECTS.forest)).toContainText("Admin");
  await expect(projects.row(SEEDED_PROJECTS.copy))
    .toContainText(`has the same id as the project "${SEEDED_PROJECTS.castle}"`);
  await expect(projects.row(SEEDED_PROJECTS.copy).getByRole("button", { name: "Open" }))
    .toHaveCount(0);
});

test("an account joins another project on request, once an admin approves it", async({
  page,
  studio,
  browser,
  baseURL
}) => {
  const member = await registerAccount(page.request, { project: kCastle });
  await studio.goto(`${kForest}/`);
  await expect(page.getByRole("dialog", { name: "Join this project" })).toBeVisible();

  await page.getByRole("button", { name: "Join", exact: true }).click();

  await expect(page.getByRole("status")).toHaveText(
    "Request sent. Sign in once an admin approves it."
  );
  const projects = new ProjectsPage(page);
  await projects.goto();
  await expect(projects.row(SEEDED_PROJECTS.forest)).toContainText("Awaiting an admin's approval");

  const admin = await browser.newContext({ baseURL });
  try {
    const adminStudio = new StudioShell(await admin.newPage());
    await signInAccount(adminStudio.page.request, kOwner);
    await adminStudio.goto(`${kForest}/`);
    await adminStudio.roster.choose(new RegExp(member), "Approve as", "Member");
    await confirmPassword(adminStudio.page);

    await expect(async() => {
      await page.reload();
      await expect(projects.row(SEEDED_PROJECTS.forest)).toContainText("Member", {
        timeout: 1_000
      });
    }).toPass();
  }
  finally {
    await admin.close();
  }
});

test("a guest without an account watches a project, seen by its members until they hide guests", async({
  page,
  studio,
  browser,
  baseURL
}) => {
  test.slow();
  const projects = new ProjectsPage(page);
  await projects.goto();
  await projects.row(SEEDED_PROJECTS.garden).getByRole("button", { name: "Open as guest" }).click();
  const badge = page.locator("studio-guest");
  await expect(badge).toContainText(/Guest\d+/);
  await studio.assets.open(MAP);
  await studio.frames.expectReady(studio.frames.only());

  const admin = await browser.newContext({ baseURL });
  try {
    const adminStudio = new StudioShell(await admin.newPage());
    await signInAccount(adminStudio.page.request, kOwner);
    await adminStudio.goto(`${kGarden}/`);
    await expect(adminStudio.roster.row(/Guests/)).toContainText("1");
    await adminStudio.assets.open(MAP);
    const frame = adminStudio.frames.only();
    await adminStudio.frames.expectReady(frame);
    const guest = frame.locator("jolly-presence-stack").getByRole("button", { name: /^Select Guest\d+/ });
    await expect(guest).toBeVisible();

    await adminStudio.page.getByRole("button", { name: "Show people: Everyone" }).click();
    await adminStudio.page.getByRole("menuitemcheckbox", { name: "Members" }).click();

    await expect(guest).toHaveCount(0);
  }
  finally {
    await admin.close();
  }

  await page.goto(`${kGarden}/play/`);
  await expect(new PlayerWindow(page).error).toContainText("no default scene");
});

test("the owner signs in, then creates, renames, deletes and imports projects", async({ page }) => {
  const projects = new ProjectsPage(page);
  await projects.goto();
  await projects.signIn(kOwner);
  await expect(projects.newProjectButton).toBeVisible();
  const archive = await page.request.get(`${kCastle}${PROJECT_URL_PATH}archive`);
  expect(archive.ok()).toBe(true);

  await projects.create("moon");
  await expect(page).toHaveURL(/\/p\/moon\/$/);
  await projects.goto();
  await projects.rename("moon", "sun");
  await expect(projects.row("sun")).toBeVisible();
  await expect(projects.row("moon")).toHaveCount(0);
  await projects.remove("sun");
  await expect(projects.row("sun")).toHaveCount(0);
  await projects.import("restored", await archive.body());

  await expect(page).toHaveURL(/\/p\/restored\/$/);
  await projects.goto();
  await expect(projects.row("restored")).toContainText("Admin");
});
