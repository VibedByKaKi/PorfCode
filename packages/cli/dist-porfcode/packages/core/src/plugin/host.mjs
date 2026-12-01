import * as PluginHost from "./host.mjs";
import '../../../schema/src/agent.mjs';
import { ProviderID } from '../../../schema/src/artifact.mjs';
import '../../../schema/src/command.mjs';
import '../../../schema/src/connection.mjs';
import '../../../schema/src/credential.mjs';
import '../../../schema/src/integration.mjs';
import { Info as Info$1, Ref } from '../../../schema/src/location.mjs';
import { ServerConfig } from '../../../schema/src/mcp.mjs';
import '../../../schema/src/model.mjs';
import '../../../schema/src/persistent-pty.mjs';
import '../../../schema/src/provider.mjs';
import '../../../schema/src/reference.mjs';
import '../../../schema/src/skill.mjs';
import { Error as Error$1 } from '../../../schema/src/tool.mjs';
import '../../../schema/src/vcs.mjs';
import '../../../schema/src/websearch.mjs';
import '../../../schema/src/worktree.mjs';
import { Server, isServer } from '../../../schema/src/event-manifest.mjs';
import { node, Service } from '../app.mjs';
import { node as node$1, Service as Service$1, ID as ID$4 } from '../agent.mjs';
import { node as node$2, Service as Service$2 } from '../artifact.mjs';
import { node as node$3, Service as Service$4 } from '../aisdk.mjs';
import { node as node$4, Service as Service$3, InvalidError } from '../automation.mjs';
import { node as node$7, Service as Service$7 } from '../command.mjs';
import { ID as ID$6, OAuth } from '../credential.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$c, Service as Service$c } from '../environment/environment.mjs';
import { node as node$8, Service as Service$8 } from '../bus.mjs';
import { node as node$9, Service as Service$9, ID, Method, AttemptID, MethodID } from '../integration.mjs';
import { node as node$a, Service as Service$a } from '../kv.mjs';
import { node as node$d, Service as Service$d } from '../location.mjs';
import { node as node$s, Service as Service$q } from '../location-service-map.mjs';
import { node as node$6, Service as Service$6, ID as ID$3 } from '../model.mjs';
import { node as node$b, Service as Service$b } from '../mcp/index.mjs';
import { node as node$p, Service as Service$n } from '../session.mjs';
import { node as node$q, Service as Service$o, Key } from '../session/instruction-entry.mjs';
import { node as node$r, Service as Service$p } from '../persistent-pty/index.mjs';
import { node as node$5, Service as Service$5, ID as ID$2 } from '../provider.mjs';
import { node as node$e, Service as Service$e, Source } from '../reference.mjs';
import { node as node$f, Service as Service$f, eventDefinition } from '../rpc.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { node as node$g, Service as Service$g, Info as Info$2 } from '../skill.mjs';
import { node as node$h, Service as Service$h } from '../tool.mjs';
import { ID as ID$5 } from '../workspace.mjs';
import { node as node$i, Service as Service$i } from '../vcs.mjs';
import { node as node$j, Service as Service$j, ID as ID$1 } from '../websearch.mjs';
import { node as node$k, Service as Service$r, Info, ListEntry, StrategyID } from '../worktree.mjs';
import { node as node$l, Service as Service$s } from '../worktree/strategies.mjs';
import { node as node$m, Service as Service$k } from '../generate.mjs';
import { node as node$n, Service as Service$l, Unattended } from '../permission.mjs';
import { node as node$o, Service as Service$m } from './hooks.mjs';
import { group } from '../../../util/src/effect/layer-node.mjs';
import { fn, flatMap, orDie, fail, gen, provide, map, asVoid, catchTags, andThen, succeed, mapError, provideService, logWarning, as, void as void_, tap, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Array as ArraySchema, decodeUnknownSync, toType } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { CreateInput } from '../../../schema/src/automation.mjs';
import { filter, never, unwrap } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const mutable = (value) => value;
const isRpcType = (type) => type.startsWith("rpc.");
const isRpcEvent = (event) => isRpcType(event.type);
const isPublicEvent = (event) => isServer(event) || isRpcEvent(event);
const make = fn("PluginHost.make")(function* (plugin, pluginID) {
  const app = yield* Service;
  const agents = yield* Service$1;
  const artifacts = yield* Service$2;
  const automations = yield* Service$3;
  const aisdk = yield* Service$4;
  const providers = yield* Service$5;
  const models = yield* Service$6;
  const commands = yield* Service$7;
  const bus = yield* Service$8;
  const integration = yield* Service$9;
  const kv = yield* Service$a;
  const mcp = yield* Service$b;
  const environment = yield* Service$c;
  const location$1 = yield* Service$d;
  const reference = yield* Service$e;
  const rpc = yield* Service$f;
  const skill = yield* Service$g;
  const tools = yield* Service$h;
  const vcs = yield* Service$i;
  const websearch = yield* Service$j;
  const generate = yield* Service$k;
  const generateText = (input) => generate.text(input).pipe(map((text) => ({ text })));
  const permission = yield* Service$l;
  const hooks = yield* Service$m;
  const sessions = yield* Service$n;
  const instructionEntries = yield* Service$o;
  const persistentPty = yield* Service$p;
  const locations = yield* Service$q;
  const worktrees = yield* Service$r;
  const worktreeStrategies = yield* Service$s;
  const currentWorktreeStrategies = environment.local ? worktreeStrategies : void 0;
  const locationInfo = (current = location$1) => new Info$1({
    directory: current.directory,
    workspaceID: current.workspaceID,
    project: current.project
  });
  const locationRef = (input) => input?.location === void 0 ? void 0 : Ref.make({
    directory: AbsolutePath.make(input.location.directory ?? location$1.directory),
    workspaceID: input.location.workspace === void 0 ? location$1.workspaceID : ID$5.make(input.location.workspace)
  });
  const isCurrentLocation = (ref) => ref.directory === location$1.directory && ref.workspaceID === location$1.workspaceID;
  const response = (effect) => effect.pipe(map((data) => ({ location: locationInfo(), data })));
  const atLocation = (ref, effect) => gen(function* () {
    return { location: locationInfo(yield* Service$d), data: yield* effect };
  }).pipe(provide(locations.get(ref)));
  const sessionPermission = (input) => permission.get(input.requestID).pipe(
    flatMap(
      (request) => request?.sessionID === input.sessionID ? succeed(request) : fail(new Error(`Permission request not found: ${input.requestID}`))
    )
  );
  const decodeWorktree = decodeUnknownEffect(Info);
  const decodeWorktrees = decodeUnknownEffect(ArraySchema(ListEntry));
  const listAgents = fn("PluginHost.listAgents")(
    (ref) => atLocation(
      ref,
      flatMap(Service$1, (agents2) => agents2.list())
    ).pipe(orDie)
  );
  const context = {
    app,
    location: locationInfo(),
    options: {},
    rpc: Object.assign(rpc.client, { register: rpc.register }),
    agent: {
      get: (input) => {
        const ref = locationRef(input);
        const output = ref && !isCurrentLocation(ref) ? listAgents(ref).pipe(
          map((result) => ({
            ...result,
            data: result.data.find((agent) => agent.id === input.agentID)
          }))
        ) : response(agents.get(input.agentID));
        return output.pipe(
          flatMap(
            (result) => result.data ? succeed({ ...result, data: result.data }) : fail(new Error(`Agent not found: ${input.agentID}`))
          )
        );
      },
      list: (input) => {
        const ref = locationRef(input);
        if (ref && !isCurrentLocation(ref)) return listAgents(ref);
        return response(agents.list());
      },
      reload: agents.reload,
      transform: (callback) => agents.transform((editor) => {
        callback({
          list: editor.list,
          get: (id) => editor.get(ID$4.make(id)),
          default: (id) => editor.default(id === void 0 ? void 0 : ID$4.make(id)),
          update: (id, update) => editor.update(ID$4.make(id), update),
          remove: (id) => editor.remove(ID$4.make(id))
        });
      })
    },
    aisdk: {
      hook: (name, callback, options) => {
        if (name === "sdk") {
          return aisdk.hook.sdk((event) => {
            if (options?.providerID !== void 0 && options.providerID !== event.model.providerID) return void_;
            const output = {
              model: mutable(event.model),
              package: event.package,
              options: event.options,
              sdk: event.sdk
            };
            return Reflect.apply(callback, void 0, [output]).pipe(
              tap(() => sync(() => event.sdk = output.sdk))
            );
          });
        }
        return aisdk.hook.language((event) => {
          if (options?.providerID !== void 0 && options.providerID !== event.model.providerID) return void_;
          const output = {
            model: mutable(event.model),
            options: event.options,
            sdk: event.sdk,
            language: event.language
          };
          return Reflect.apply(callback, void 0, [output]).pipe(
            tap(() => sync(() => event.language = output.language))
          );
        });
      }
    },
    provider: {
      list: () => response(providers.available()),
      get: (input) => providers.get(ID$2.make(input.providerID)).pipe(
        flatMap(
          (provider) => provider === void 0 ? fail(new Error(`Provider not found: ${input.providerID}`)) : response(succeed(provider))
        )
      ),
      reload: providers.reload,
      transform: (callback) => providers.transform((editor) => {
        callback({
          list: editor.list,
          get: (id) => editor.get(ID$2.make(id)),
          add: (definition) => editor.add({
            ...definition,
            sourceConnection: definition.sourceConnection && connectionInfo(definition.sourceConnection)
          }),
          update: (id, update) => editor.update(ID$2.make(id), update),
          remove: (id) => editor.remove(ID$2.make(id)),
          models: {
            set: (id, models2) => editor.models.set(ID$2.make(id), models2),
            update: (providerID, modelID, update) => editor.models.update(ID$2.make(providerID), ID$3.make(modelID), update),
            remove: (providerID, modelID) => editor.models.remove(ID$2.make(providerID), ID$3.make(modelID))
          }
        });
      })
    },
    model: {
      list: (input) => response(models.available(input?.types)),
      default: () => response(models.default()),
      reload: models.reload,
      transform: (callback) => models.transform(
        (editor) => callback({
          list: (providerID) => editor.list(providerID === void 0 ? void 0 : ID$2.make(providerID)),
          get: (providerID, modelID) => editor.get(ID$2.make(providerID), ID$3.make(modelID)),
          update: (providerID, modelID, update) => editor.update(ID$2.make(providerID), ID$3.make(modelID), update),
          remove: (providerID, modelID) => editor.remove(ID$2.make(providerID), ID$3.make(modelID)),
          default: {
            get: editor.default.get,
            set: (providerID, modelID) => editor.default.set(ID$2.make(providerID), ID$3.make(modelID))
          },
          provider: {
            list: editor.provider.list,
            get: (id) => editor.provider.get(ID$2.make(id))
          }
        })
      )
    },
    command: {
      list: () => response(commands.list()),
      reload: commands.reload,
      transform: commands.transform
    },
    credential: {
      activate: (input) => integration.connection.activate(input.credentialID)
    },
    event: {
      // The bus only delivers the requested types, which TypeScript cannot follow through the generic signature.
      subscribe: ((input) => {
        if (!input?.types?.length) return bus.subscribe().pipe(filter(isPublicEvent));
        const unknown = new Array();
        const [first, ...rest] = input.types.flatMap((type) => {
          if (isRpcType(type)) return [eventDefinition(type)];
          const definition = Server.get(type);
          if (!definition) unknown.push(type);
          return definition ? [definition] : [];
        });
        const events = first ? bus.subscribe([first, ...rest]) : never;
        if (unknown.length === 0) return events;
        return unwrap(
          logWarning("ignoring unknown event types", { pluginID, types: unknown }).pipe(as(events))
        );
      })
    },
    experimental: {
      terminal: {
        read: (input) => persistentPty.read(input.sessionID, input.lines)
      },
      generate: {
        text: generateText,
        image: generate.image,
        decisions: generate.decisions
      },
      artifact: {
        reload: artifacts.reload,
        transform: (callback) => artifacts.transform((editor) => {
          callback({
            add: (definition) => editor.add({
              id: ProviderID.make(definition.id),
              name: definition.name,
              capabilities: definition.capabilities,
              prompt: definition.prompt,
              create: definition.create,
              read: definition.read,
              update: definition.update,
              delete: definition.delete
            }),
            remove: (id) => editor.remove(ProviderID.make(id)),
            default: {
              get: () => editor.default.get(),
              set: (providerID) => editor.default.set(providerID === void 0 ? void 0 : ProviderID.make(providerID))
            }
          });
        })
      },
      automation: {
        // A plugin has no UI listener to answer an interactive ask, so asks settle unattended, as they do over HTTP.
        // A JavaScript plugin can pass any shape, so validate it against the type-side schema before storing it.
        create: (input) => decodeUnknownEffect(toType(CreateInput))(input).pipe(
          mapError((error) => new InvalidError({ reason: error.message })),
          flatMap((decoded) => automations.create(decoded)),
          provideService(Unattended, [])
        ),
        list: (input) => automations.list(input),
        delete: (input) => automations.remove(input.automationID)
      }
    },
    generate: {
      text: generateText
    },
    integration: {
      list: () => response(integration.list()),
      get: fn(function* (input) {
        const item = yield* integration.get(ID.make(input.integrationID));
        if (!item) return yield* fail(new Error(`Integration not found: ${input.integrationID}`));
        return yield* response(succeed(item));
      }),
      connect: {
        key: (input) => integration.connection.key({
          integrationID: ID.make(input.integrationID),
          key: input.key,
          answer: input.answer,
          label: input.label
        }),
        external: (input) => integration.connection.external({
          integrationID: ID.make(input.integrationID),
          methodID: MethodID.make(input.methodID),
          answer: input.answer,
          label: input.label
        })
      },
      oauth: {
        connect: (input) => response(
          integration.oauth.connect({
            integrationID: ID.make(input.integrationID),
            methodID: MethodID.make(input.methodID),
            answer: input.answer,
            label: input.label
          })
        ),
        status: (input) => response(
          integration.oauth.status({
            integrationID: ID.make(input.integrationID),
            attemptID: AttemptID.make(input.attemptID)
          })
        ),
        complete: (input) => integration.oauth.complete({
          integrationID: ID.make(input.integrationID),
          attemptID: AttemptID.make(input.attemptID),
          code: input.code
        }),
        cancel: (input) => integration.oauth.cancel({
          integrationID: ID.make(input.integrationID),
          attemptID: AttemptID.make(input.attemptID)
        })
      },
      command: {
        connect: (input) => response(
          integration.command.connect({
            integrationID: ID.make(input.integrationID),
            methodID: MethodID.make(input.methodID),
            label: input.label
          })
        ),
        status: (input) => response(
          integration.command.status({
            integrationID: ID.make(input.integrationID),
            attemptID: AttemptID.make(input.attemptID)
          })
        ),
        cancel: (input) => integration.command.cancel({
          integrationID: ID.make(input.integrationID),
          attemptID: AttemptID.make(input.attemptID)
        })
      },
      reload: integration.reload,
      connection: {
        active: (id) => integration.connection.active(ID.make(id)),
        resolve: (connection) => integration.connection.resolve(connectionInfo(connection)),
        status: (input) => integration.connection.status({
          integrationID: ID.make(input.integrationID),
          connection: connectionInfo(input.connection),
          status: input.status
        })
      },
      transform: (callback) => integration.transform((editor) => {
        callback({
          list: editor.list,
          get: (id) => editor.get(ID.make(id)),
          update: (id, update) => editor.update(ID.make(id), update),
          remove: (id) => editor.remove(ID.make(id)),
          method: {
            list: (id) => editor.method.list(ID.make(id)),
            update: (input) => editor.method.update(methodImplementation(input)),
            remove: (id, method) => editor.method.remove(ID.make(id), decodeUnknownSync(Method)(method))
          }
        });
      })
    },
    mcp: {
      list: (input) => {
        const ref = locationRef(input);
        if (ref && !isCurrentLocation(ref))
          return atLocation(
            ref,
            flatMap(Service$b, (mcp2) => mcp2.servers())
          );
        return response(mcp.servers());
      },
      reload: mcp.reload,
      transform: (callback) => mcp.transform((editor) => {
        callback({
          list: () => editor.list().map(([name, config]) => [name, mutable(config)]),
          get: (name) => mutable(editor.get(name)),
          set: (name, config) => editor.set(name, decodeUnknownSync(ServerConfig)(config)),
          update: editor.update,
          remove: editor.remove
        });
      })
    },
    permission: {
      hook: (name, callback) => hooks.register("permission", name, callback),
      list: (input) => permission.forSession(input.sessionID),
      get: sessionPermission,
      reply: (input) => sessionPermission(input).pipe(
        andThen(
          () => permission.reply({ requestID: input.requestID, reply: input.decision, message: input.message })
        )
      ),
      // Plain rejections stay defects, as for built-in tools, so they end the step.
      assert: (input) => permission.assert(input).pipe(
        catchTags({
          "Permission.BlockedError": (error) => fail(new Error$1({ message: error.message, error })),
          "Permission.CorrectedError": (error) => fail(new Error$1({ message: error.feedback, error })),
          "Session.NotFoundError": (error) => fail(new Error$1({ message: `Session not found: ${error.sessionID}`, error }))
        })
      )
    },
    plugin: {
      list: () => response(plugin.list())
    },
    reference: {
      list: () => response(reference.list()),
      reload: reference.reload,
      transform: (callback) => reference.transform((editor) => {
        callback({
          add: (name, source) => editor.add(name, decodeUnknownSync(Source)(source)),
          remove: editor.remove,
          list: editor.list,
          get: editor.get
        });
      })
    },
    skill: {
      list: () => response(skill.list()),
      reload: skill.reload,
      transform: (callback) => skill.transform((editor) => {
        callback({
          list: () => mutable(editor.list()),
          get: editor.get,
          add: (value) => editor.add(decodeUnknownSync(Info$2)(value)),
          update: editor.update,
          remove: editor.remove
        });
      })
    },
    storage: storage(kv, pluginID),
    shell: {
      hook: (name, callback) => hooks.register("shell", name, callback)
    },
    tool: {
      transform: tools.transform,
      reload: tools.reload,
      list: tools.list,
      hook: (name, callback) => hooks.register("tool", name, callback)
    },
    vcs: {
      get: () => response(vcs.info()),
      base: () => response(vcs.base()),
      branch: {
        list: (input) => response(vcs.branches({ search: input?.search, limit: input?.limit }))
      },
      status: () => response(vcs.status()),
      diff: (input) => response(vcs.diff(input.mode, { context: input.context, base: input.base })),
      transform: vcs.transform,
      reload: vcs.reload
    },
    websearch: {
      providers: () => response(websearch.providers()),
      query: (input) => response(
        websearch.query({
          query: input.query,
          providerID: input.providerID === void 0 ? void 0 : ID$1.make(input.providerID)
        })
      ),
      reload: websearch.reload,
      transform: (callback) => websearch.transform((editor) => {
        callback({
          add: (definition) => editor.add({
            id: ID$1.make(definition.id),
            name: definition.name,
            execute: definition.execute
          }),
          default: {
            get: editor.default.get,
            set: (selection) => editor.default.set(
              selection === false || selection === "random" ? selection : ID$1.make(selection)
            )
          }
        });
      })
    },
    worktree: {
      list: worktrees.list,
      create: (input) => worktrees.create(input, currentWorktreeStrategies),
      refresh: (input) => worktrees.refresh(input, currentWorktreeStrategies).pipe(asVoid),
      remove: (input) => worktrees.remove(input, currentWorktreeStrategies),
      reload: worktreeStrategies.reload,
      transform: (callback) => worktreeStrategies.transform(
        (editor) => callback({
          add: (definition) => editor.add({
            id: StrategyID.make(definition.id),
            create: (input) => definition.create(input).pipe(flatMap(decodeWorktree)),
            remove: (input) => definition.remove(input),
            list: (directory) => definition.list(directory).pipe(flatMap(decodeWorktrees))
          })
        })
      )
    },
    session: {
      hook: (name, callback, options) => hooks.register("session", name, callback, options),
      list: sessions.list,
      create: (input) => sessions.create({
        id: input?.id,
        title: input?.title,
        agent: input?.agent,
        model: input?.model,
        metadata: input?.metadata,
        permissions: input?.permissions,
        ...input?.parentID === void 0 ? {
          location: input?.location ?? Ref.make({ directory: location$1.directory, workspaceID: location$1.workspaceID })
        } : { parentID: input.parentID }
      }),
      get: (input) => sessions.get(input.sessionID),
      remove: (input) => sessions.remove(input.sessionID),
      switchAgent: sessions.switchAgent,
      switchModel: sessions.switchModel,
      prompt: sessions.prompt,
      generate: sessions.generate,
      command: (input) => sessions.command({ ...input, command: input.name }),
      compact: sessions.compact,
      update: fn(function* (input) {
        yield* sessions.get(input.sessionID);
        if (input.title !== void 0) yield* sessions.rename({ sessionID: input.sessionID, title: input.title });
        if (input.metadata !== void 0)
          yield* sessions.setMetadata({ sessionID: input.sessionID, metadata: input.metadata });
        if (input.permissions !== void 0)
          yield* sessions.setPermissions({ sessionID: input.sessionID, permissions: input.permissions });
        if (input.archived !== void 0)
          yield* (input.archived ? sessions.archive : sessions.unarchive)(input.sessionID);
      }),
      move: sessions.move,
      synthetic: sessions.synthetic,
      interrupt: (input) => sessions.interrupt(input.sessionID, { resume: input.resume }).pipe(map((interrupted) => ({ interrupted }))),
      wait: (input) => sessions.wait(input.sessionID),
      context: (input) => sessions.context(input.sessionID),
      instructions: {
        entry: {
          list: fn(function* (input) {
            yield* sessions.get(input.sessionID);
            return yield* instructionEntries.list(input.sessionID);
          }),
          put: fn(function* (input) {
            const key = yield* decodeUnknownEffect(Key)(input.key);
            yield* sessions.get(input.sessionID);
            yield* instructionEntries.put({ ...input, key });
          }),
          remove: fn(function* (input) {
            const key = yield* decodeUnknownEffect(Key)(input.key);
            yield* sessions.get(input.sessionID);
            yield* instructionEntries.remove({ ...input, key });
          })
        }
      }
    }
  };
  return context;
});
const requirements = group([
  node,
  node$1,
  node$2,
  node$3,
  node$4,
  node$5,
  node$6,
  node$7,
  node$8,
  node$9,
  node$a,
  node$b,
  node$c,
  node$d,
  node$e,
  node$f,
  node$g,
  node$h,
  node$i,
  node$j,
  node$k,
  node$l,
  node$m,
  node$n,
  node$o,
  node$p,
  node$q,
  node$r,
  node$s
]);
function storage(kv, pluginID) {
  const namespace = `plugin:${pluginID.split("").map((value) => value.charCodeAt(0).toString(16).padStart(4, "0")).join("")}:`;
  return {
    get: (key) => kv.get(namespace + key),
    set: (key, value) => kv.set(namespace + key, value),
    remove: (key) => kv.remove(namespace + key),
    scan: (options) => kv.scan({
      prefix: namespace + options.prefix,
      after: options.after === void 0 ? void 0 : namespace + options.after,
      limit: options.limit
    }).pipe(
      map((result) => {
        const entries = result.entries.map((entry) => ({
          key: entry.key.slice(namespace.length),
          value: entry.value
        }));
        if (result.next === void 0) return { entries };
        return { entries, next: result.next.slice(namespace.length) };
      })
    )
  };
}
function methodImplementation(input) {
  if ("authorize" in input) {
    const refresh = input.refresh;
    return {
      integrationID: ID.make(input.integrationID),
      method: { ...input.method, id: MethodID.make(input.method.id) },
      authorize: (answer) => input.authorize(answer).pipe(
        map((authorization) => {
          if (authorization.mode === "auto") {
            return {
              ...authorization,
              callback: authorization.callback.pipe(map(credential))
            };
          }
          return {
            ...authorization,
            callback: (code) => authorization.callback(code).pipe(map(credential))
          };
        })
      ),
      ...refresh ? { refresh: (value) => refresh(value).pipe(map(credential)) } : {},
      ...input.revoke ? { revoke: input.revoke } : {},
      ...input.label ? { label: input.label } : {}
    };
  }
  if (input.method.type === "env") {
    return {
      integrationID: ID.make(input.integrationID),
      method: input.method
    };
  }
  if (input.method.type === "command") {
    return {
      integrationID: ID.make(input.integrationID),
      method: { ...input.method, id: MethodID.make(input.method.id) }
    };
  }
  if (input.method.type === "external") {
    return {
      integrationID: ID.make(input.integrationID),
      method: { ...input.method, id: MethodID.make(input.method.id) }
    };
  }
  return {
    integrationID: ID.make(input.integrationID),
    method: input.method
  };
}
function connectionInfo(connection) {
  return connection.type === "credential" ? { ...connection, id: ID$6.make(connection.id) } : connection;
}
function credential(value) {
  return OAuth.make({ ...value, methodID: MethodID.make(value.methodID) });
}

export { make, requirements, storage };
