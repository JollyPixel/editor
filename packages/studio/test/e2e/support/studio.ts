// Import Third-party Dependencies
import {
  expect,
  type Locator,
  type Page
} from "@playwright/test";

// Import Internal Dependencies
import {
  AccountBadge,
  Roster,
  SignInDialog
} from "./account.ts";
import {
  AssetBrowser,
  MAP
} from "./assets.ts";
import { StudioHeader } from "./header.ts";
import { Home } from "./home.ts";
import { SettingsPage } from "./settings.ts";
import { ShareLinksPane } from "./shares.ts";
import {
  EditorFrames,
  EditorTabs
} from "./tabs.ts";

export class StudioShell {
  readonly page: Page;
  readonly assets: AssetBrowser;
  readonly tabs: EditorTabs;
  readonly frames: EditorFrames;
  readonly home: Home;
  readonly header: StudioHeader;
  readonly signIn: SignInDialog;
  readonly account: AccountBadge;
  readonly roster: Roster;
  readonly shareLinks: ShareLinksPane;
  readonly settings: SettingsPage;
  readonly theme: Locator;
  readonly offlineFallback: Locator;

  constructor(
    page: Page
  ) {
    this.page = page;
    this.assets = new AssetBrowser(page);
    this.tabs = new EditorTabs(page);
    this.frames = new EditorFrames(page);
    this.home = new Home(page);
    this.header = new StudioHeader(page);
    this.signIn = new SignInDialog(page);
    this.account = new AccountBadge(page);
    this.roster = new Roster(page);
    this.settings = new SettingsPage(page);
    this.shareLinks = new ShareLinksPane(page, this.account, this.settings);
    this.theme = page.locator("jolly-scope").first();
    this.offlineFallback = page.getByRole("button", { name: "Work offline" });
  }

  async goto(
    path = "/"
  ): Promise<void> {
    await this.page.goto(path);
  }

  async open(): Promise<void> {
    await this.goto();
    await expect(this.assets.row(MAP)).toBeVisible();
  }

  async openOffline(): Promise<void> {
    await this.goto("/?offline");
    await this.assets.expectSeeded();
  }

  async openFromHome(
    name: string
  ): Promise<void> {
    await this.tabs.home.click();
    await this.assets.open(name);
  }
}
