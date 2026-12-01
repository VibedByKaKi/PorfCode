import { intro as Ge, outro as Fe, spinner as J, log as T, text as et, select as ze } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { selectIntegration } from '../../../ui/integration-picker.mjs';
import { handlePromptErrors, requireInteractive, openUrl, prompt } from '../../../ui/prompt.mjs';
import { errorMessage } from '../../../util/error.mjs';
import { answerForm, secret } from './form.mjs';
import { createClient, connectMethods, request, location, loadIntegrations, resolveIntegration, resolveMethod } from './shared.mjs';
import { fn, fail, tapCause, sync, addFinalizer, ignore, tap, raceFirst, andThen, never, sleep, as, catch as catch_ } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const integrationPriority = /* @__PURE__ */ new Map([
  ["opencode-go", 0],
  ["opencode", 1],
  ["openai", 2],
  ["anthropic", 3],
  ["claude-agent", 4],
  ["github-copilot", 5],
  ["google", 6]
]);
const login_default = handler(
  Commands.commands.auth.commands.login,
  fn("cli.auth.login")(
    (input) => login({
      target: getOrUndefined(input.target),
      method: getOrUndefined(input.method),
      answer: input.answer
    }).pipe(handlePromptErrors)
  )
);
const login = fn("cli.auth.login.run")(function* (input) {
  if (!input.target)
    yield* requireInteractive("Pass an integration ID or name when running without an interactive terminal");
  Ge("Connect an integration");
  const client = yield* createClient();
  const integration = yield* findIntegration(client, input.target);
  const methods = connectMethods(integration);
  if (methods.length === 0) yield* fail(new Error(`${integration.name} has no interactive login methods`));
  const method = yield* chooseMethod(methods, input.method);
  const answer = yield* answerForm(method.type === "command" ? void 0 : method.form, input.answer);
  yield* authenticate(client, integration, method, answer);
  Fe("Done");
});
const findIntegration = fn("cli.auth.login.integration")(function* (client, target) {
  if (target && URL.canParse(target)) {
    const protocol = new URL(target).protocol;
    if (protocol === "http:" || protocol === "https:") {
      const progress = J();
      progress.start("Discovering authentication provider...");
      yield* request((signal) => client.experimental.integration.wellknown.add({ url: target, location }, { signal })).pipe(
        tap(() => sync(() => progress.stop("Authentication provider discovered"))),
        tapCause(() => sync(() => progress.stop("Discovery failed", 1)))
      );
    }
  }
  const integrations = yield* loadIntegrations(client);
  if (target) return yield* resolveIntegration(integrations, target);
  const choices = loginChoices(integrations);
  if (choices.length === 0) return yield* fail(new Error("No authentication integrations are available"));
  const id = yield* prompt(() => selectIntegration(choices));
  return yield* resolveIntegration(integrations, id);
});
function loginChoices(integrations) {
  return integrations.filter((integration) => connectMethods(integration).length > 0).filter(
    (integration) => integration.id !== "opencode-go" || integration.connections.some((connection) => connection.type === "credential")
  ).toSorted(
    (a, b) => Number(b.metadata?.source === "mcp") - Number(a.metadata?.source === "mcp") || (integrationPriority.get(a.id) ?? integrationPriority.size) - (integrationPriority.get(b.id) ?? integrationPriority.size) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
  ).map((integration) => ({
    value: integration.id,
    label: integration.name,
    category: integration.metadata?.source === "mcp" ? "MCP" : integrationPriority.has(integration.id) ? "Popular" : "Services",
    connected: integration.connections.length > 0
  }));
}
const chooseMethod = fn("cli.auth.login.method")(function* (methods, target) {
  if (target) return yield* resolveMethod(methods, target);
  if (methods.length === 1) return methods[0];
  yield* requireInteractive("Pass --method when running without an interactive terminal");
  const id = yield* prompt(
    () => ze({
      message: "Select login method",
      options: methods.map((method) => {
        if (method.type === "key") return { value: "key", label: method.label ?? "API key" };
        return { value: method.id, label: method.label };
      })
    })
  );
  return yield* resolveMethod(methods, id);
});
const authenticate = fn("cli.auth.login.authenticate")(function* (client, integration, method, answer) {
  if (method.type === "key") return yield* keyLogin(client, integration, method, answer);
  if (method.type === "command") return yield* commandLogin(client, integration, method);
  if (method.type === "external") return yield* externalLogin(client, integration, method, answer);
  return yield* oauthLogin(client, integration, method, answer);
});
const externalLogin = fn("cli.auth.login.external")(function* (client, integration, method, answer) {
  const progress = J();
  progress.start("Saving credential...");
  yield* request(
    (signal) => client.integration.connect.external(
      { integrationID: integration.id, methodID: method.id, answer, location },
      { signal }
    )
  ).pipe(
    tap(() => sync(() => progress.stop(`Connected to ${integration.name}`))),
    tapCause(() => sync(() => progress.stop("Authentication failed", 1)))
  );
});
const keyLogin = fn("cli.auth.login.key")(function* (client, integration, method, answer) {
  const key = yield* secret(method.label ?? `Enter your ${integration.name} API key`);
  const progress = J();
  progress.start("Saving credential...");
  yield* request(
    (signal) => client.integration.connect.key({ integrationID: integration.id, key, answer, location }, { signal })
  ).pipe(
    tap(() => sync(() => progress.stop(`Connected to ${integration.name}`))),
    tapCause(() => sync(() => progress.stop("Authentication failed", 1)))
  );
});
const oauthLogin = fn("cli.auth.login.oauth")(function* (client, integration, method, answer, label) {
  const progress = J();
  progress.start("Starting authorization...");
  const started = yield* request(
    (signal) => client.integration.oauth.connect(
      { integrationID: integration.id, methodID: method.id, answer, label, location },
      { signal }
    )
  ).pipe(tapCause(() => sync(() => progress.stop("Authentication failed", 1))));
  const attempt = started.data;
  yield* addFinalizer(
    () => request(
      () => client.integration.oauth.cancel(
        { integrationID: integration.id, attemptID: attempt.attemptID, location },
        { signal: AbortSignal.timeout(5e3) }
      )
    ).pipe(ignore)
  );
  progress.stop("Authorization started");
  T.info(attempt.instructions);
  T.info(attempt.url);
  if (process.stdin.isTTY && process.stdout.isTTY) yield* openUrl(attempt.url);
  if (attempt.mode === "code") {
    yield* requireInteractive("This login requires an interactive terminal to enter the authorization code");
    const code = yield* prompt(
      () => et({ message: "Paste the authorization code", validate: (value) => !value ? "Required" : void 0 })
    );
    const completing = J();
    completing.start("Completing authorization...");
    yield* request(
      (signal) => client.integration.oauth.complete(
        { integrationID: integration.id, attemptID: attempt.attemptID, code, location },
        { signal }
      )
    ).pipe(
      tap(() => sync(() => completing.stop(`Connected to ${integration.name}`))),
      tapCause(() => sync(() => completing.stop("Authentication failed", 1)))
    );
    return;
  }
  T.step("Waiting for authorization...");
  const wait = waitForOAuth(client, integration.id, attempt.attemptID);
  const status = attempt.paste && process.stdin.isTTY && process.stdout.isTTY ? yield* raceFirst(
    wait,
    pasteRedirect(client, integration.id, attempt.attemptID).pipe(andThen(never))
  ) : yield* wait;
  if (status.status === "complete") {
    T.success(`Connected to ${integration.name}`);
    return;
  }
  if (status.status === "failed") yield* fail(new Error(status.message));
  yield* fail(new Error("Authorization expired"));
});
const commandLogin = fn("cli.auth.login.command")(function* (client, integration, method) {
  const progress = J();
  progress.start("Starting authentication command...");
  const started = yield* request(
    (signal) => client.integration.command.connect({ integrationID: integration.id, methodID: method.id, location }, { signal })
  ).pipe(tapCause(() => sync(() => progress.stop("Authentication failed", 1))));
  yield* addFinalizer(
    () => request(
      () => client.integration.command.cancel(
        {
          integrationID: integration.id,
          attemptID: started.data.attemptID,
          location
        },
        { signal: AbortSignal.timeout(5e3) }
      )
    ).pipe(ignore)
  );
  progress.stop("Authentication command started");
  let printed = 0;
  T.step("Waiting for authentication command...");
  const status = yield* waitForCommand(client, integration.id, started.data.attemptID, (message) => {
    const end = message.lastIndexOf("\n") + 1;
    if (end <= printed) return;
    const output = message.slice(printed, end).trim();
    printed = end;
    if (output) T.message(output);
  });
  if (status.status === "complete") {
    T.success(`Connected to ${integration.name}`);
    return;
  }
  if (status.status === "failed") yield* fail(new Error(status.message));
  yield* fail(new Error("Authentication expired"));
});
const pasteRedirect = fn("cli.auth.login.oauth.paste")(function* (client, integrationID, attemptID) {
  while (true) {
    const code = yield* prompt(
      (signal) => et({
        message: "If the browser can't reach this machine, paste the URL it was redirected to",
        validate: (value) => !value ? "Required" : void 0,
        signal
      })
    );
    const pasted = yield* request(
      (signal) => client.integration.oauth.complete({ integrationID, attemptID, code, location }, { signal })
    ).pipe(
      as(true),
      catch_((error) => sync(() => T.error(errorMessage(error))).pipe(as(false)))
    );
    if (pasted) return;
  }
});
const waitForOAuth = fn("cli.auth.login.oauth.wait")(function* (client, integrationID, attemptID) {
  while (true) {
    const response = yield* request(
      (signal) => client.integration.oauth.status({ integrationID, attemptID, location }, { signal })
    );
    if (response.data.status !== "pending") return response.data;
    yield* sleep(500);
  }
});
const waitForCommand = fn("cli.auth.login.command.wait")(function* (client, integrationID, attemptID, update) {
  while (true) {
    const response = yield* request(
      (signal) => client.integration.command.status({ integrationID, attemptID, location }, { signal })
    );
    if (response.data.status !== "pending") return response.data;
    if (response.data.message) update(response.data.message);
    yield* sleep(500);
  }
});

export { login_default as default, loginChoices, oauthLogin };
