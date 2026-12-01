import { intro as Ge, spinner as J, outro as Fe } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { handlePromptErrors, requireInteractive } from '../../../ui/prompt.mjs';
import { createClient, loadIntegrations, request } from './shared.mjs';
import { chooseIntegration, chooseCredential } from './account.mjs';
import { fn, tap, sync, tapCause } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const logout_default = handler(
  Commands.commands.auth.commands.logout,
  fn("cli.auth.logout")(
    (input) => logout({
      target: getOrUndefined(input.target),
      credential: getOrUndefined(input.credential)
    }).pipe(handlePromptErrors)
  )
);
const logout = fn("cli.auth.logout.run")(function* (input) {
  if (!input.target)
    yield* requireInteractive("Pass an integration ID or name when running without an interactive terminal");
  if (!input.credential)
    yield* requireInteractive("Pass a credential ID or label when running without an interactive terminal");
  Ge("Log out of an account");
  const client = yield* createClient();
  const integrations = yield* loadIntegrations(client);
  const integration = yield* chooseIntegration(integrations, input.target);
  const credentialID = yield* chooseCredential(integration, "log out", input.credential);
  const progress = J();
  progress.start("Removing credential...");
  yield* request((signal) => client.credential.remove({ credentialID }, { signal })).pipe(
    tap(() => sync(() => progress.stop(`Removed account from ${integration.name}`))),
    tapCause(() => sync(() => progress.stop("Failed to remove credential", 1)))
  );
  Fe("Done");
});

export { logout_default as default };
