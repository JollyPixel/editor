// CONSTANTS
export const INSTALLED_GOLEM_KEY = "jollyPixelInstalledGolem";
const kCheckoutLauncher = "node <checkout>/packages/golem/dist/bin/jolly-golem.js";

export interface InstalledGolem {
  commandLine(): Promise<string>;
}

declare global {
  interface Window {
    [INSTALLED_GOLEM_KEY]?: InstalledGolem;
  }
}

export function launcherCommandLine(): Promise<string> {
  return window[INSTALLED_GOLEM_KEY]?.commandLine() ??
    Promise.resolve(kCheckoutLauncher);
}
