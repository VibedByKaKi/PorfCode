import { Service } from '../../client/src/effect/service.mjs';
import { ClientError } from '../../client/src/promise/generated/client-error.mjs';
import { make } from '../../client/src/promise/client.mjs';
import { noTimeoutFetch } from '../../util/src/no-timeout-fetch.mjs';
import { setTimeout } from 'node:timers/promises';
import { readStdin } from './util/io.mjs';
import { usingInteractiveStdin, createMiniHost, INTERACTIVE_INPUT_ERROR } from './mini-host.mjs';
import { resolveSessionTarget, parseSessionTargetModel } from './session-target.mjs';
import { session } from './env.mjs';

class MiniInputError extends Error {
}
async function runMini(input) {
  try {
    validate(input);
    await usingInteractiveStdin(async (terminal) => {
      const initialInput = mergeInput(process.stdin.isTTY ? void 0 : await readStdin(), input.prompt);
      const frontendTask = import('../../tui/src/mini/index.mjs');
      const directory = process.cwd();
      const connection = createMiniConnection(input.server);
      const sdk = connection.sdk;
      const environment = input.server.reconnect ? session() : void 0;
      const requested = parseModel(input.model);
      const model = requested ? { providerID: requested.providerID, modelID: requested.id } : void 0;
      const prepare = prepareTarget(input.agent);
      const resolveTarget = async (initial, signal) => {
        const resolved = await resolveMiniTarget({
          sdk: initial,
          reconnect: connection.reconnect,
          signal,
          resolve: (client) => resolveSessionTarget({
            client,
            location: { directory },
            continue: input.continue,
            session: input.session,
            fork: input.fork,
            model: requested,
            agent: input.agent,
            environment,
            prepare,
            signal
          }).catch((error) => {
            if (error instanceof Error && error.message === "Session not found")
              throw new MiniInputError(error.message);
            throw error;
          })
        });
        const target = resolved.value;
        return {
          sdk: resolved.sdk,
          sessionID: target.session.id,
          sessionTitle: target.session.title,
          location: target.location,
          model: target.model ? { providerID: target.model.providerID, modelID: target.model.id } : void 0,
          variant: target.model?.variant,
          agent: target.agent,
          resume: target.resume
        };
      };
      const create = (client, next, signal) => resolveSessionTarget({
        client,
        location: { directory: next.location.directory },
        agent: next.agent,
        environment,
        model: next.model ? { providerID: next.model.providerID, id: next.model.modelID, variant: next.variant } : void 0,
        prepare,
        signal
      }).then((target) => ({
        sessionID: target.session.id,
        sessionTitle: target.session.title,
        location: target.location,
        model: target.model ? { providerID: target.model.providerID, modelID: target.model.id } : void 0,
        variant: target.model?.variant,
        agent: target.agent,
        resume: false
      }));
      const frontend = await frontendTask;
      return frontend.runMiniFrontend({
        host: createMiniHost({ terminal, directory, paths: input.paths }),
        sdk,
        directory,
        target: resolveTarget,
        reconnect: connection.reconnect,
        createSession: create,
        agent: input.agent,
        model,
        variant: requested?.variant,
        files: [],
        initialInput,
        replay: input.replay ?? true,
        replayLimit: input.replayLimit,
        demo: input.demo,
        tuiConfig: input.tuiConfig,
        config: input.config
      });
    });
  } catch (error) {
    if (error instanceof MiniInputError || error instanceof Error && error.message === INTERACTIVE_INPUT_ERROR)
      fail(error.message);
    throw error;
  }
}
function createMiniConnection(input) {
  const make$1 = (endpoint) => make({
    baseUrl: endpoint.url,
    headers: Service.headers(endpoint),
    // Session waits can remain idle until background work finishes.
    fetch: noTimeoutFetch
  });
  const reconnect = input.reconnect;
  return {
    sdk: make$1(input.endpoint),
    reconnect: reconnect ? async (signal) => {
      const endpoint = await reconnect(signal);
      return make$1(endpoint);
    } : void 0
  };
}
async function resolveMiniTarget(input) {
  let sdk = input.sdk;
  while (true) {
    try {
      return { sdk, value: await input.resolve(sdk) };
    } catch (error) {
      if (!input.reconnect || !(error instanceof ClientError) || error.reason !== "Transport") throw error;
      while (true) {
        try {
          sdk = await input.reconnect(input.signal);
          break;
        } catch (resolveError) {
          if (input.signal.aborted) throw resolveError;
          await setTimeout(250, void 0, { signal: input.signal });
        }
      }
    }
  }
}
function validateMiniTerminal() {
  if (!process.stdout.isTTY) fail("opencode mini requires a TTY stdout");
}
function mergeInput(piped, prompt) {
  if (!prompt) return piped || void 0;
  if (!piped) return prompt;
  return piped + "\n" + prompt;
}
function validate(input) {
  validateMiniTerminal();
  if (input.replayLimit !== void 0 && (!Number.isInteger(input.replayLimit) || input.replayLimit <= 0)) {
    fail("--replay-limit must be a positive integer");
  }
  if (input.fork && !input.continue && !input.session) fail("--fork requires --continue or --session");
}
function parseModel(value) {
  try {
    return parseSessionTargetModel(value);
  } catch {
    throw new MiniInputError("--model must use the format provider/model[#variant]");
  }
}
function prepareTarget(requestedAgent) {
  return async (input) => ({ model: input.model, agent: requestedAgent ?? input.agent });
}
function fail(message) {
  process.stderr.write(`\x1B[91m\x1B[1mError: \x1B[0m${message}
`);
  process.exit(1);
}

export { createMiniConnection, mergeInput, resolveMiniTarget, runMini, validateMiniTerminal };
