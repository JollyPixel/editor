// Import Third-party Dependencies
import { PROJECT_URL_PATH } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  test,
  expect
} from "../fixtures.ts";
import {
  E2E_PASSWORD,
  registerAccount,
  signInAccount,
  uniqueUsername
} from "../support/account.ts";
import {
  ProjectsPage,
  confirmDialog
} from "../support/projects.ts";
import { StudioShell } from "../support/studio.ts";
import {
  FOREST_DESCRIPTION,
  SEEDED_PROJECTS
} from "./seededProjects.ts";

// CONSTANTS
const kOwner = uniqueUsername();
const kCastle = `/p/${SEEDED_PROJECTS.castle}`;
const kForest = `/p/${SEEDED_PROJECTS.forest}`;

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

test("the header names the project and switches to another one or to the projects page", async({
  page,
  studio
}) => {
  await signInAccount(page.request, kOwner);
  await studio.goto(`${kCastle}/`);
  const switcher = page.locator("studio-project-switcher jolly-button");
  await expect(switcher).toContainText(SEEDED_PROJECTS.castle);
  await expect(page).toHaveTitle(new RegExp(`^${SEEDED_PROJECTS.castle} `));

  await switcher.click();
  await expect(page.getByRole("menuitem", { name: SEEDED_PROJECTS.copy })).toBeDisabled();
  await page.getByRole("menuitem", { name: SEEDED_PROJECTS.forest }).click();

  await expect(page).toHaveURL(new RegExp(`${kForest}/$`));
  await expect(switcher).toContainText(SEEDED_PROJECTS.forest);
  await switcher.click();
  await page.getByRole("menuitem", { name: "All projects" }).click();
  await expect(page).toHaveURL(/\/projects\/$/);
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

test("a visitor finds a listed project and asks to join it with a new account", async({ page }) => {
  const projects = new ProjectsPage(page);
  const username = uniqueUsername();
  await projects.goto();
  await expect(projects.row(SEEDED_PROJECTS.forest)).toContainText(FOREST_DESCRIPTION);
  await expect(projects.row(SEEDED_PROJECTS.castle)).toHaveCount(0);

  await projects.row(SEEDED_PROJECTS.forest)
    .getByRole("button", { name: "Request access" })
    .click();
  await expect(page.getByRole("dialog", { name: "Create an account" })).toBeVisible();
  const dialog = page.locator("studio-sign-in");
  await dialog.getByLabel("Username").fill(username);
  await dialog.getByLabel("Password").fill(E2E_PASSWORD);
  await dialog.getByRole("button", { name: "Create account", exact: true }).click();

  await expect(projects.header).toContainText(username);
  await expect(projects.row(SEEDED_PROJECTS.forest)).toContainText("Awaiting an admin's approval");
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

test("the owner archives, downloads, restores and deletes a project", async({ page }) => {
  const projects = new ProjectsPage(page);
  await projects.goto();
  await projects.signIn(kOwner);
  await projects.create("attic");
  await expect(page).toHaveURL(/\/p\/attic\/$/);
  await projects.goto();

  await projects.archive("attic");
  await expect(projects.row("attic")).toHaveCount(0);
  await projects.showArchived();
  await expect(projects.archivedRow("attic")).toContainText("Archived");
  const download = await projects.downloadArchived("attic");
  expect(download.suggestedFilename()).toBe("attic.zip");

  await projects.create("attic");
  await expect(page).toHaveURL(/\/p\/attic\/$/);
  await projects.goto();
  await projects.showArchived();
  await projects.restoreAs("attic", "loft");
  await expect(projects.row("loft")).toContainText("Admin");
  await expect(projects.archivedRow("attic")).toHaveCount(0);

  await projects.remove("loft");
  await expect(projects.row("loft")).toHaveCount(0);
  await projects.showArchived();
  await expect(projects.archivedRow("loft")).toContainText("Deleted, kept until");
});

test("the owner removes a member, deletes an account and hands over the server", async({
  page,
  studio,
  request
}) => {
  const removed = await registerAccount(request, { project: kCastle });
  const deleted = await registerAccount(request, { project: kCastle });
  const heir = await registerAccount(request, { project: kCastle });
  await signInAccount(page.request, kOwner);
  await studio.goto(`${kCastle}/`);

  await studio.roster.choose(new RegExp(removed), "Remove from project");
  await confirmDialog(page, `Remove "${removed}" from this project?`, "Remove");
  await expect(studio.roster.row(new RegExp(removed))).toHaveCount(0);

  await studio.roster.choose(new RegExp(deleted), "Delete account");
  await confirmDialog(page, `Delete the account "${deleted}"?`, "Delete");
  await expect(studio.roster.row(new RegExp(deleted))).toHaveCount(0);

  await studio.roster.choose(new RegExp(heir), "Transfer server ownership");
  await confirmDialog(page, `Make "${heir}" the owner?`, "Transfer");
  await expect(studio.roster.row(new RegExp(heir)).getByTitle("Owner")).toBeVisible();

  const projects = new ProjectsPage(page);
  await projects.goto();
  await expect(projects.row(SEEDED_PROJECTS.castle)).toContainText("Admin");
  await expect(projects.newProjectButton).toHaveCount(0);
});
