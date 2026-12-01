import { intro as Ge, spinner as J, outro as Fe } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { handlePromptErrors, requireInteractive } from '../../../ui/prompt.mjs';
import { createClient, loadIntegrations, request } from './shared.mjs';
import { chooseIntegration, chooseCredential } from './account.mjs';
import { fn, tap, sync, tapCause } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const _switch = handler(
  Commands.commands.auth.commands.switch,
  fn("cli.auth.switch")(
    (input) => switchAccount({
      target: getOrUndefined(input.target),
      credential: getOrUndefined(input.credential)
    }).pipe(handlePromptErrors)
  )
);
const switchAccount = fn("cli.auth.switch.run")(function* (input) {
  if (!input.target)
    yield* requireInteractive("Pass an integration ID or name when running without an interactive terminal");
  if (!input.credential)
    yield* requireInteractive("Pass a credential ID or label when running without an interactive terminal");
  Ge("Switch account");
  const client = yield* createClient();
  const integrations = yield* loadIntegrations(client);
  const integration = yield* chooseIntegration(integrations, input.target);
  const credentialID = yield* chooseCredential(integration, "switch to", input.credential);
  const progress = J();
  progress.start("Switching account...");
  yield* request((signal) => client.credential.activate({ credentialID }, { signal })).pipe(
    tap(() => sync(() => progress.stop(`Switched account for ${integration.name}`))),
    tapCause(() => sync(() => progress.stop("Failed to switch account", 1)))
  );
  Fe("Done");
});

export { _switch as default };
