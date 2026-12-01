import * as ACPCatalog from "./catalog.mjs";
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { CatalogLoadError, CatalogNotReadyError } from './error.mjs';
import { fnUntraced, scope, void as void_, forEach, flatMap, ignore, forkIn, catchCause, logWarning, ensuring, forkScoped, map, fn, suspend, andThen, sync, onExit, repeat, retry, all, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, succeed, await as _await, done, makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { runForEach, unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { hasInterruptsOnly } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { make as make$2, changes, get, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SubscriptionRef.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { spaced, upTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const builtinCommands = /* @__PURE__ */ new Map([
  ["compact", { description: "Compact the session", start: "compaction" }]
]);
function findModel(models, ref) {
  return models.find((model) => model.providerID === ref.providerID && model.id === ref.id);
}
const reloadOn = /* @__PURE__ */ new Set([
  "model.updated",
  "agent.updated",
  "command.updated",
  "skill.updated",
  "provider.updated"
]);
const make = fnUntraced(function* (client) {
  const scope$1 = yield* scope;
  const entries = /* @__PURE__ */ new Map();
  const connected = yield* make$1();
  const reload = (entry2) => suspend(() => {
    const target = ++entry2.requestedGeneration;
    return entry2.lock.withPermit(
      suspend(() => {
        if (entry2.loadedGeneration >= target) return void_;
        const generation = entry2.requestedGeneration;
        return load(client, entry2.cwd).pipe(
          flatMap((next) => set(entry2.catalog, next)),
          ignore,
          andThen(
            sync(() => {
              entry2.loadedGeneration = generation;
            })
          )
        );
      })
    );
  });
  yield* client.event.subscribe().pipe(
    runForEach((event) => {
      if (event.type === "server.connected") return succeed(connected, void 0);
      if (!reloadOn.has(event.type)) return void_;
      const directory = event.location?.directory;
      const targets = directory === void 0 ? [...entries.values()] : [entries.get(FSUtil.resolve(directory))];
      return forEach(
        targets.filter((entry2) => entry2 !== void 0),
        (entry2) => _await(entry2).pipe(flatMap(reload), ignore, forkIn(scope$1)),
        { discard: true }
      );
    }),
    catchCause(
      (cause) => hasInterruptsOnly(cause) ? void_ : logWarning("ACP catalog event stream failed", cause)
    ),
    ensuring(succeed(connected, void 0)),
    forkScoped
  );
  const create = fnUntraced(function* (cwd) {
    yield* _await(connected);
    return {
      cwd,
      catalog: yield* make$2(yield* load(client, cwd)),
      lock: makeUnsafe(1),
      requestedGeneration: 0,
      loadedGeneration: 0
    };
  });
  const entry = (cwd) => suspend(() => {
    const key = FSUtil.resolve(cwd);
    const cached = entries.get(key);
    if (cached) return _await(cached);
    const loading = makeUnsafe$1();
    entries.set(key, loading);
    return create(cwd).pipe(
      onExit((exit) => {
        if (isFailure(exit)) entries.delete(key);
        return done(loading, exit);
      }),
      forkIn(scope$1),
      andThen(_await(loading))
    );
  });
  return {
    get: fnUntraced(function* (cwd) {
      const loaded = yield* entry(cwd);
      return yield* get(loaded.catalog);
    }),
    reload: fn("cli.acp.catalog.reload")(function* (cwd) {
      yield* reload(yield* entry(cwd));
    }),
    changes: (cwd) => unwrap(entry(cwd).pipe(map((loaded) => changes(loaded.catalog))))
  };
});
const poll = spaced("25 millis").pipe(upTo({ duration: "5 seconds" }));
const load = fn("cli.acp.catalog.load")(function* (client, cwd) {
  yield* client.plugin.list({ location: { directory: cwd } }).pipe(repeat({ until: (plugins) => plugins.data.length > 0, schedule: poll }), ignore);
  return yield* read(client, cwd).pipe(
    retry({ while: (error) => error._tag === "ACPCatalogNotReadyError", schedule: poll })
  );
});
const read = fnUntraced(function* (client, cwd) {
  const location = { directory: cwd };
  const [modelResult, defaultResult, agentResult, commandResult, skillResult, providerResult] = yield* all(
    [
      client.model.list({ location }),
      client.model.default({ location }),
      client.agent.list({ location }),
      client.command.list({ location }),
      client.skill.list({ location }),
      client.provider.list({ location })
    ],
    { concurrency: "unbounded" }
  ).pipe(mapError((cause) => new CatalogLoadError({ cause })));
  const models = modelResult.data.filter((model) => model.enabled);
  const preferred = defaultResult.data;
  const defaultModel = preferred ? findModel(models, preferred) : models[0];
  if (!defaultModel) return yield* new CatalogNotReadyError({ reason: "models" });
  const agents = agentResult.data.filter((agent) => agent.mode !== "subagent" && !agent.hidden);
  const defaultAgent = agents[0];
  if (!defaultAgent) return yield* new CatalogNotReadyError({ reason: "agents" });
  const commands = commandResult.data.filter((command) => !builtinCommands.has(command.name));
  const commandNames = new Set(commands.map((command) => command.name));
  return {
    models,
    defaultModel: {
      providerID: defaultModel.providerID,
      id: defaultModel.id,
      variant: defaultModel.variants.find((variant) => variant.id === "default")?.id
    },
    modes: agents.map((agent) => ({ id: agent.id, name: agent.name, description: agent.description })),
    defaultModeID: defaultAgent.id,
    commands,
    skills: skillResult.data.filter((skill) => !builtinCommands.has(skill.id) && !commandNames.has(skill.id)),
    providerNames: new Map(providerResult.data.map((provider) => [provider.id, provider.name]))
  };
});

export { builtinCommands, findModel, make };
