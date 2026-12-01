import * as McpConnection from "./connection.mjs";
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service } from '../environment/environment.mjs';
import { SessionExpiredError, NeedsAuthError, ConnectError } from './errors.mjs';
import { absurd } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { void as void_, andThen, ensuring, gen, all, orElseSucceed, catchIf, flatMap, fail, suspend, acquireUseRelease, promise, succeed, map, provideService, exit, annotateLogs, tapError, logInfo, ignore } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { close, provide, fork } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { void as void_$1, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const KINDS = ["tools", "resources", "prompts", "skills"];
const readCatalog = (client) => all(
  {
    resources: client.resources(),
    // Some servers declare resources without implementing template listing.
    templates: client.resourceTemplates().pipe(orElseSucceed(() => []))
  },
  { concurrency: "unbounded" }
);
const invalid = (events, error) => ({
  client: void 0,
  tools: void 0,
  prompts: void 0,
  skills: void 0,
  start: events.connecting.pipe(
    andThen(events.failed({ status: "failed", error: error.message }, false)),
    ensuring(events.settled)
  ),
  stop: void_,
  recovering: (client, run) => run(client),
  catalog: readCatalog
});
function make(input) {
  let state = { _tag: "Idle" };
  const current = () => {
    switch (state._tag) {
      case "Connected":
        return state;
      case "Idle":
        return void 0;
      default:
        return absurd();
    }
  };
  const update = (client, catalogs) => {
    const live = current();
    if (live?.client === client) state = { ...live, ...catalogs };
  };
  const whenLive = (client) => (effect) => input.callbacks(
    suspend(() => current()?.client === client ? effect : void_).pipe(input.lock, ignore)
  );
  const refreshTools = (client) => client.tools().pipe(map((tools) => update(client, { tools })));
  const refreshPrompts = (client) => client.prompts().pipe(
    map((prompts) => update(client, { prompts })),
    andThen(input.events.changed("prompts"))
  );
  const refreshSkills = (client) => client.skills ? client.skills.list().pipe(
    map((skills) => update(client, { skills })),
    andThen(input.events.changed("skills"))
  ) : void_;
  const recover = (client) => gen(function* () {
    if (current()?.client !== client) return;
    yield* logInfo("mcp session expired, reconnecting", { server: input.spec.name });
    if (input.events.expired) yield* input.events.expired;
    yield* stop;
    yield* start;
  }).pipe(input.lock);
  const refused = (client, message) => suspend(
    () => current()?.client === client ? input.events.closed({ status: "needs_auth", error: message }) : void_
  ).pipe(input.lock);
  const recovering = (client, run) => {
    const attempt = (target) => run(target).pipe(
      tapError(
        (error) => error instanceof NeedsAuthError ? refused(target, error.message) : void_
      )
    );
    return attempt(client).pipe(
      catchIf(
        (error) => error instanceof SessionExpiredError,
        (error) => recover(client).pipe(
          flatMap(() => {
            const replacement = current()?.client;
            return replacement ? attempt(replacement) : fail(error);
          })
        )
      )
    );
  };
  const watch = (client) => {
    const live = whenLive(client);
    client.onClose((reason) => live(input.events.closed({ status: "failed", error: reason })));
    client.onSessionExpired(() => input.fork(recover(client)));
    client.onToolsChanged(() => live(refreshTools(client).pipe(andThen(input.events.changed("tools")))));
    client.onPromptsChanged(() => live(refreshPrompts(client)));
    client.onResourcesChanged(() => live(input.events.changed("resources").pipe(andThen(refreshSkills(client)))));
  };
  const start = suspend(
    () => gen(function* () {
      yield* input.events.connecting;
      const target = input.spec.target;
      const result = yield* acquireUseRelease(
        fork(input.scope),
        (scope) => gen(function* () {
          const authProvider = yield* input.authProvider;
          const { McpClient } = yield* promise(() => import('./client.mjs'));
          const opened2 = yield* McpClient.connect({
            ...input.spec,
            server: input.spec.name,
            authProvider,
            elicitation: input.elicitation,
            roots: !input.shared,
            events: true
          }).pipe(
            flatMap(
              (client) => input.shared && !client.modern ? succeed({ _tag: "Legacy", client }) : client.tools().pipe(map((tools) => ({ _tag: "Listed", client, tools })))
            ),
            provideService(Service, input.environment),
            provideService(Fetch, input.fetch),
            provide(scope),
            (effect) => target.type === "remote" && !input.shared ? input.endpointLoads.withLock(target.config.url)(effect) : effect
          );
          switch (opened2._tag) {
            case "Legacy":
              return opened2;
            case "Listed":
              state = {
                _tag: "Connected",
                scope,
                client: opened2.client,
                tools: opened2.tools,
                prompts: [],
                skills: []
              };
              watch(opened2.client);
              return opened2;
            default:
              return absurd();
          }
        }),
        (scope) => current()?.scope === scope ? void_ : close(scope, void_$1)
      ).pipe(exit);
      if (isFailure(result)) {
        const error = squash(result.cause);
        return yield* input.events.failed(
          error instanceof NeedsAuthError ? { status: "needs_auth", error: error.message } : { status: "failed", error: error instanceof Error ? error.message : String(error) },
          error instanceof ConnectError && error.answered === true
        );
      }
      const opened = result.value;
      switch (opened._tag) {
        case "Legacy":
          return yield* input.events.legacy?.(opened.client.protocolVersion) ?? void_;
        case "Listed":
          yield* input.events.connected;
          whenLive(opened.client)(refreshPrompts(opened.client));
          whenLive(opened.client)(refreshSkills(opened.client));
          return;
        default:
          return absurd();
      }
    }).pipe(
      ensuring(input.events.settled),
      annotateLogs({
        server: input.spec.name,
        directory: input.spec.directory,
        connectionID: crypto.randomUUID()
      })
    )
  );
  const stop = gen(function* () {
    const scope = current()?.scope;
    if (!scope) return;
    state = { _tag: "Idle" };
    yield* close(scope, void_$1);
    for (const kind of KINDS) yield* input.events.changed(kind);
  });
  return {
    get client() {
      return current()?.client;
    },
    get tools() {
      return current()?.tools;
    },
    get prompts() {
      return current()?.prompts;
    },
    get skills() {
      return current()?.skills;
    },
    start,
    stop,
    recovering,
    catalog: (client) => recovering(client, readCatalog)
  };
}

export { KINDS, invalid, make, readCatalog };
