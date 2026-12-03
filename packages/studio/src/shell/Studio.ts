// Import Third-party Dependencies
import {
  LitElement,
  css,
  html,
  nothing,
  type TemplateResult
} from "lit";
import {
  customElement,
  query,
  state
} from "lit/decorators.js";
import {
  createRef,
  ref
} from "lit/directives/ref.js";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";
import type { CatalogShare } from "@jolly-pixel/editor.host";
import { titleBarInsets } from "@jolly-pixel/editor.host/frame";
import {
  LazyTemplate,
  NotificationQueue
} from "@jolly-pixel/ui";
import "@jolly-pixel/ui/elements/context-menu";
import "@jolly-pixel/ui/elements/notifications";
import "@jolly-pixel/ui/elements/tab";
import "@jolly-pixel/ui/elements/tabs";
import "@jolly-pixel/ui/elements/toolbar";
import { errorMessage } from "@jolly-pixel/utils";
import type { PreferenceScopes } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetBrowserOptions } from "./assets/AssetBrowser.ts";
import { AssetKindSet } from "../catalog/AssetKindSet.ts";
import { ChangeController } from "./ChangeController.ts";
import {
  STUDIO_USER_CHANGE,
  type StudioUser
} from "../accounts/StudioUser.ts";
import {
  DOCS_TAB_ID,
  SETTINGS_TAB_ID,
  StudioSession,
  type AssetOpenOptions,
  type StudioSessionOptions
} from "./StudioSession.ts";
import { SettingsSections } from "./settings/SettingsSections.ts";
import type { SettingsOpenEvent } from "./settings/SettingsOpenEvent.ts";
import { DocsLibrary } from "./docs/DocsLibrary.ts";
import type { StudioDocs } from "./docs/StudioDocs.ts";
import type { StudioPlay } from "../play/StudioPlay.ts";
import { BrowserState } from "../browser/BrowserState.ts";
import type { StudioErrorEvent } from "./StudioErrorEvent.ts";
import { HOME_TAB_ID } from "../tabs/EditorTabs.ts";
import { TabMenu } from "../tabs/TabMenu.ts";
import type { StudioSettings } from "./settings/StudioSettings.ts";
import { StudioAgentChat } from "../golem/StudioAgentChat.ts";
import { CatalogPresence } from "../catalog/CatalogPresence.ts";
import type { GolemConsoleHost } from "./golem/golemConsole.ts";
import "./home/StudioHome.ts";
import "./account/AccountBadge.ts";
import "./play/PlayButton.ts";
import "./header/HeaderActions.ts";
import "./header/ProjectSwitcher.ts";
import type { HostedProject } from "../projects/HostedProject.ts";
import "./golem/GolemChatPane.ts";

export interface StudioOptions extends Pick<
  StudioSessionOptions,
  "editors" | "scopes" | "console" | "confirmEvict" | "confirmClose"
> {
  share: CatalogShare;
  user: StudioUser;
  hosted: HostedProject | null;
  settings: SettingsSections;
  docs: DocsLibrary;
}

@customElement("jolly-studio")
export class Studio extends LitElement implements GolemConsoleHost {
  static override styles = css`
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      background: var(--studio-window);
      color: var(--jolly-text);
      font-family: var(--jolly-font-family);
      font-size: var(--jolly-font-size);

      --studio-gutter: var(--jolly-space-2);
      --studio-gutter-tight: var(--jolly-space-1);
      --studio-radius: var(--jolly-radius-md);
      --studio-window: light-dark(
        var(--jolly-surface-sunken),
        color-mix(in oklab, var(--jolly-surface-sunken), black 12%)
      );
      --studio-board: var(--jolly-surface);
      --studio-card: color-mix(
        in oklab,
        var(--jolly-surface),
        var(--jolly-surface-raised)
      );
      --studio-card-head-height: 36px;
      --studio-light: light-dark(
        rgb(255 255 255 / 70%),
        rgb(255 255 255 / 5%)
      );
      --studio-shade: light-dark(rgb(0 0 0 / 7%), rgb(0 0 0 / 30%));
      --studio-bevel:
        inset 0 1px 0 var(--studio-light),
        inset 0 -1px 0 var(--studio-shade);
    }

    #studio-header {
      display: flex;
      flex: 0 0 auto;
      align-items: flex-end;
      gap: var(--studio-gutter);
      min-height: env(titlebar-area-height, 0px);
      padding-block: var(--studio-gutter) 0;
      ${titleBarInsets(css`var(--studio-gutter)`)}
      app-region: drag;
    }

    jolly-frame-menu,
    studio-project-switcher {
      margin-block-end: 2px;
    }

    #editor-tabs::part(tab) {
      app-region: no-drag;
    }

    #editor-tabs {
      flex: 1 1 auto;
      min-width: 0;

      --jolly-control-height: 34px;
      --jolly-tab-icon-size: 20px;
      --jolly-tab-close-size: 20px;
      --jolly-tab-close-icon-size: 12px;
      --jolly-tab-text-max-width: 24ch;
    }

    #editor-tabs::part(list) {
      gap: 2px;
    }

    #editor-tabs::part(tab) {
      border-radius: var(--studio-radius) var(--studio-radius) 0 0;
      background: color-mix(in oklab, var(--studio-board) 50%, transparent);
      color: var(--jolly-text-muted);
    }

    #editor-tabs::part(tab):hover {
      background: color-mix(in oklab, var(--studio-board) 80%, transparent);
      color: var(--jolly-text);
    }

    #editor-tabs::part(tab-selected),
    #editor-tabs::part(tab-selected):hover {
      background: var(--studio-board);
      color: var(--jolly-text);
      box-shadow: inset 0 1px 0 var(--studio-light);
    }

    #editor-tabs::part(tab-selected)::after {
      background: transparent;
    }

    #editor-tabs::part(tab-dragging),
    #editor-tabs::part(tab-dragging):hover {
      background: var(--studio-board);
      color: var(--jolly-text);
      box-shadow:
        inset 0 1px 0 var(--studio-light),
        var(--jolly-shadow-floating);
    }

    #editor-tabs::part(close) {
      margin-inline: 4px;
    }

    #studio-actions {
      flex: 0 0 auto;
      gap: var(--studio-gutter);
      margin-block-end: 2px;
      app-region: no-drag;
    }

    #studio-actions .divider {
      align-self: stretch;
      width: 1px;
      margin-block: 6px;
      background: var(--jolly-border);
    }

    studio-play-button[hidden] + .divider {
      display: none;
    }

    #studio-body {
      display: flex;
      flex: 1;
      min-height: 0;
    }

    #workbench {
      position: relative;
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      margin: 0 var(--studio-gutter) var(--studio-gutter);
      padding: var(--studio-gutter);
      overflow: hidden;
      border-radius: 0 var(--studio-radius) var(--studio-radius);
      background: var(--studio-board);
      box-shadow: inset 0 -1px 0 var(--studio-shade);
    }

    #workbench:has(#editor-frames > iframe:not([hidden])) {
      margin: 0 var(--studio-gutter-tight) var(--studio-gutter-tight);
      padding: var(--studio-gutter-tight);
      border-radius: var(--studio-radius);
    }

    #editor-frames {
      position: relative;
      flex: 1;
      min-height: 0;
    }

    #editor-frames:has(> iframe:not([hidden]))::after {
      position: absolute;
      inset: 0;
      border-radius: var(--studio-radius);
      box-shadow: 0 0 0 calc(var(--studio-radius) / 2) var(--studio-board);
      content: "";
      pointer-events: none;
    }

    #editor-frames iframe {
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
    }

    #editor-frames iframe[hidden] {
      display: none;
    }

    .studio-page {
      height: 100%;
    }

    .studio-page[hidden] {
      display: none;
    }

    jolly-notifications {
      --jolly-notifications-inset: calc(var(--studio-gutter) * 3);
    }
  `;

  @state()
  declare _assets: AssetBrowserOptions | null;

  @state()
  declare _sections: SettingsSections;

  @state()
  declare _docsLibrary: DocsLibrary;

  @state()
  declare _hosted: HostedProject | null;

  @query("jolly-tabs")
  declare _strip: HTMLElementTagNameMap["jolly-tabs"] | null;

  @query("#editor-frames")
  declare _frames: HTMLElement | null;

  @query("#studio-home")
  declare _home: HTMLElement | null;

  @query("#studio-settings")
  declare _settings: HTMLElement | null;

  @query("studio-settings")
  declare _settingsPage: StudioSettings | null;

  @query("#studio-docs")
  declare _docs: HTMLElement | null;

  @query("studio-docs")
  declare _docsPage: StudioDocs | null;

  @query("#tab-menu")
  declare _tabMenu: HTMLElementTagNameMap["jolly-context-menu"] | null;

  @query("jolly-notifications")
  declare _notifications: HTMLElementTagNameMap["jolly-notifications"] | null;

  @query("studio-golem-chat")
  declare _golemChat: HTMLElementTagNameMap["studio-golem-chat"] | null;

  @state()
  declare _agentChat: StudioAgentChat | null;

  @state()
  declare _play: StudioPlay | null;

  #session: StudioSession | null = null;
  #tabActions: TabMenu | null = null;
  #presence: CatalogPresence | null = null;
  #scopes: PreferenceScopes | null = null;
  #browserState = new BrowserState();
  #homeTab = createRef<HTMLElementTagNameMap["jolly-tab"]>();
  #settingsPage = new LazyTemplate(
    this,
    () => import("./settings/StudioSettings.ts")
  );
  #docsPage = new LazyTemplate(
    this,
    () => import("./docs/StudioDocs.ts")
  );
  #lazyPages = new Map([
    [
      SETTINGS_TAB_ID,
      {
        label: "Settings",
        template: this.#settingsPage
      }
    ],
    [
      DOCS_TAB_ID,
      {
        label: "Docs",
        template: this.#docsPage
      }
    ]
  ]);
  #notifications = new NotificationQueue();
  #user = new ChangeController<StudioUser>(
    this,
    STUDIO_USER_CHANGE,
    (user) => [
      user.onPreferenceError((message) => this.#fail(message))
    ]
  );

  constructor() {
    super();
    this._assets = null;
    this._play = null;
    this._agentChat = null;
    this._sections = SettingsSections.EMPTY;
    this._docsLibrary = DocsLibrary.EMPTY;
    this._hosted = null;
  }

  async attach(
    options: StudioOptions
  ): Promise<void> {
    await this.updateComplete;
    const homeTab = this.#homeTab.value;
    if (
      this._strip === null ||
      homeTab === undefined ||
      this._frames === null ||
      this._home === null ||
      this._settings === null ||
      this._docs === null
    ) {
      throw new Error("The studio must be connected before it is attached.");
    }

    this.#session?.dispose();
    const { share, user } = options;
    const { catalog } = share;
    const session = new StudioSession({
      catalog,
      share,
      user,
      scopes: options.scopes,
      editors: options.editors,
      console: options.console,
      confirmEvict: options.confirmEvict,
      confirmClose: options.confirmClose,
      slots: {
        strip: this._strip,
        homeTab,
        frames: this._frames,
        home: this._home,
        settings: this._settings,
        docs: this._docs
      },
      browserState: this.#browserState,
      notifications: this.#notifications,
      onTabsChange: this.#onTabsChange,
      play: user.playTarget === null ?
        undefined :
        {
          ...user.playTarget,
          failed: (message) => this.#fail(`Game error: ${message}`),
          warned: (message) => this.#notifications.notify({
            tone: "warning",
            source: "Game",
            title: message
          })
        }
    });
    this.#session = session;
    this._play = session.play;
    this.#scopes = options.scopes;
    this._sections = options.settings;
    this._docsLibrary = options.docs;
    this._hosted = options.hosted;
    this.#user.attach(user);
    this._agentChat?.dispose();
    this.#presence?.dispose();
    if (user.online) {
      this._agentChat = StudioAgentChat.join(
        user.client,
        this.#notifications,
        user.agentTokens
      );
      this.#presence = new CatalogPresence(user.client.room(CATALOG_ROOM));
    }
    else {
      this._agentChat = null;
      this.#presence = null;
    }
    this._assets = {
      catalog,
      kinds: session.kinds,
      kindFilter: user.project,
      presence: this.#presence,
      shares: user.shares,
      browserState: this.#browserState,
      notifications: this.#notifications,
      previews: session.previews
    };
    await session.restoreTabs();
    this.#onTabsChange();
  }

  openSettings(
    section?: string
  ): void {
    if (section !== undefined) {
      this.#browserState.settingsSection = section;
      this._settingsPage?.requestUpdate();
    }
    this.#session?.tabs.openPage(SETTINGS_TAB_ID);
  }

  openDocs(
    page?: string
  ): void {
    if (page !== undefined) {
      this.#browserState.docsPage = page;
      this._docsPage?.requestUpdate();
    }
    this.#session?.tabs.openPage(DOCS_TAB_ID);
  }

  openGolemChat(
    message?: string
  ): void {
    const chat = this._agentChat;
    if (chat === null) {
      return;
    }

    chat.show();
    if (message !== undefined && message.trim() !== "") {
      chat.say(message).catch((error: unknown) => {
        this.#fail(`Message not sent: ${errorMessage(error)}`);
      });
    }
    void this._golemChat?.focusPrompt();
  }

  stopGolems(): number {
    return this._agentChat?.stopOwnBridges() ?? 0;
  }

  reloadEditor(
    name: string
  ): void {
    this.#session?.reloadEditor(name);
  }

  openAsset(
    assetId: string,
    options: Pick<AssetOpenOptions, "tag"> = {}
  ): Promise<boolean> {
    return this.#session?.openAsset(
      assetId,
      options
    ) ?? Promise.resolve(false);
  }

  protected override firstUpdated(): void {
    this._notifications?.attach(this.#notifications);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#session?.dispose();
    this.#session = null;
    this._agentChat?.dispose();
    this._agentChat = null;
    this.#presence?.dispose();
    this.#presence = null;
    this.#notifications.dispose();
  }

  override render(): TemplateResult {
    const user = this.#user.current;
    const account = user?.account ?? null;

    return html`
      <header id="studio-header">
        <jolly-frame-menu></jolly-frame-menu>
        <studio-project-switcher
          .project=${this._hosted}
        ></studio-project-switcher>
        <jolly-tabs
          id="editor-tabs"
          reorderable
          value=${HOME_TAB_ID}
          @jolly-tab-context-request=${this.#openTabMenu}
        >
          <jolly-tab
            ${ref(this.#homeTab)}
            value=${HOME_TAB_ID}
            label="Home"
            icon="home"
            icon-only
            fixed
          ></jolly-tab>
        </jolly-tabs>
        <jolly-context-menu
          id="tab-menu"
          label="Tab actions"
          @jolly-context-action=${this.#onTabAction}
        ></jolly-context-menu>
        <jolly-toolbar id="studio-actions" label="Studio actions">
          <studio-play-button
            .play=${this._play}
            ?pending=${this._assets === null}
            @settings-open=${this.#openSettings}
          ></studio-play-button>
          <div class="divider" role="separator"></div>
          <studio-header-actions
            .user=${user}
            .browserState=${this.#browserState}
            .notifications=${this.#notifications}
            .play=${this._play}
            .agentChat=${this._agentChat}
            @console-toggle=${this.#toggleConsole}
            @settings-open=${this.#openSettings}
            @docs-open=${this.#openDocs}
            @golem-chat-toggle=${this.#toggleGolemChat}
          ></studio-header-actions>
          ${account === null ? nothing : html`
            <div class="divider" role="separator"></div>
            <studio-account
              .account=${account}
              .avatar=${account.avatar ?? ""}
              @sign-out=${this.#signOut}
              @settings-open=${this.#openSettings}
            ></studio-account>
          `}
        </jolly-toolbar>
      </header>
      <div id="studio-body">
        <section id="workbench">
          <div id="editor-frames">
            <studio-home
              id="studio-home"
              role="region"
              aria-label="Home"
              .assets=${this._assets}
              @asset-open=${this.#onAssetOpen}
              .user=${user}
              .agentChat=${this._agentChat}
              .browserState=${this.#browserState}
              @studio-error=${this.#logError}
            ></studio-home>
            <div
              id="studio-settings"
              class="studio-page"
              role="region"
              aria-label="Settings"
              hidden
            >${this.#settingsPage.render(() => html`
              <studio-settings
                .sections=${this._sections}
                .scopes=${this.#scopes}
                .user=${user}
                .catalog=${this._assets?.catalog ?? null}
                .kinds=${this._assets?.kinds ?? AssetKindSet.EMPTY}
                .browserState=${this.#browserState}
                @avatar-change=${this.#replaceAvatar}
                @asset-open=${this.#onAssetOpen}
              ></studio-settings>
            `)}</div>
            <div
              id="studio-docs"
              class="studio-page"
              role="region"
              aria-label="Docs"
              hidden
            >${this.#docsPage.render(() => html`
              <studio-docs
                .library=${this._docsLibrary}
                .browserState=${this.#browserState}
              ></studio-docs>
            `)}</div>
          </div>
          <jolly-notifications></jolly-notifications>
        </section>
        ${this._agentChat === null ? nothing : html`
          <studio-golem-chat
            role="complementary"
            aria-label="Golem chat"
            .chat=${this._agentChat}
            .catalog=${this._assets?.catalog ?? null}
            @settings-open=${this.#openSettings}
            @asset-open=${this.#onAssetOpen}
          ></studio-golem-chat>
        `}
      </div>
    `;
  }

  readonly #signOut = (): void => {
    const user = this.#user.current;
    if (user?.online) {
      void user.signOut();
    }
  };

  readonly #replaceAvatar = async(
    event: HTMLElementEventMap["avatar-change"]
  ): Promise<void> => {
    const user = this.#user.current;
    if (!user?.online) {
      return;
    }

    try {
      await user.replaceAvatar(event.detail.image);
    }
    catch (error) {
      this.#fail(
        `Avatar not changed: ${errorMessage(error)}`
      );
    }
  };

  readonly #onTabsChange = (): void => {
    const tabs = this.#session?.tabs;
    if (tabs === undefined) {
      return;
    }

    this.#presence?.showTabs(tabs.ids(), tabs.active);
    const page = this.#lazyPages.get(tabs.active);
    if (page !== undefined) {
      void page.template.ready().catch((error: unknown) => {
        this.#fail(
          `${page.label} failed to load: ${errorMessage(error)}`
        );
      });
    }
  };

  readonly #toggleConsole = (): void => {
    this.#session?.toggleConsole();
  };

  readonly #toggleGolemChat = (): void => {
    if (this._agentChat?.visible) {
      this._agentChat.hide();
    }
    else {
      this.openGolemChat();
    }
  };

  readonly #openSettings = (
    event: SettingsOpenEvent
  ): void => {
    this.openSettings(event.section);
  };

  readonly #openDocs = (): void => {
    this.openDocs();
  };

  readonly #openTabMenu = (
    event: HTMLElementEventMap["jolly-tab-context-request"]
  ): void => {
    const tabs = this.#session?.tabs;
    const { value, x, y } = event.detail;
    if (tabs === undefined || !tabs.has(value) || this._tabMenu === null) {
      return;
    }

    this.#tabActions = new TabMenu(tabs, value);
    this._tabMenu.items = this.#tabActions.entries;
    this._tabMenu.openAt(x, y);
  };

  readonly #onTabAction = (
    event: HTMLElementEventMap["jolly-context-action"]
  ): void => {
    if (this.#tabActions?.run(event.detail.id) === "window-blocked") {
      this.#notifications.notify({
        tone: "warning",
        title: "The editor window did not open.",
        message: "Allow pop-ups for this site, then try again."
      });
    }
  };

  readonly #onAssetOpen = (
    event: HTMLElementEventMap["asset-open"]
  ): void => {
    const { assetId, tag } = event.detail;
    void this.openAsset(assetId, tag === undefined ? {} : { tag });
  };

  readonly #logError = (
    event: StudioErrorEvent
  ): void => {
    this.#fail(event.detail.message);
  };

  #fail(
    message: string
  ): void {
    this.#notifications.notify({
      tone: "error",
      title: message
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "jolly-studio": Studio;
  }
}
