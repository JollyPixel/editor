// Import Internal Dependencies
import { GateServer } from "./GateServer.ts";
import { GateSettings } from "./GateSettings.ts";
import { IdentityStore } from "./identity/IdentityStore.ts";
import { PageBundle } from "./pages/PageBundle.ts";
import { StudioSignIn } from "./signin/StudioSignIn.ts";

// CONSTANTS
const kShutdownSignals = ["SIGINT", "SIGTERM"] as const;

const settings = GateSettings.parse(process.env);
const providers = [...settings.providers()];
const gate = new GateServer({
  publicUrl: settings.publicUrl,
  studio: new StudioSignIn({
    studioUrl: settings.studioUrl,
    secret: settings.trustedSignInSecret,
    publicUrl: settings.publicUrl
  }),
  identities: await IdentityStore.open(settings.database(process.cwd())),
  providers,
  pages: await PageBundle.read(),
  footerLinks: settings.footerLinks,
  trustProxy: settings.trustProxy
});
const url = await gate.listen(settings.port, settings.host);
const offered = providers.map((provider) => provider.label).join(", ") || "no provider";
console.info(`Gate listening on ${url} for ${settings.publicUrl.origin}, offering ${offered}`);

for (const signal of kShutdownSignals) {
  process.once(signal, () => {
    console.info(`${signal} received, closing the gate.`);
    gate[Symbol.asyncDispose]().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
}
