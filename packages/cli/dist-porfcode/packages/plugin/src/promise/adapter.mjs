import { Error as Error$1 } from '../../../schema/src/tool.mjs';
import { define } from '../effect/plugin.mjs';
import { AssertInput } from '../permission.mjs';
import { gen, promise, context, acquireRelease, void as void_, runPromiseWith, flatMap, forEach, tryPromise, map, fn, addFinalizer, runPromise, logError, fail, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { encodeUnknownEffect, decodeUnknownEffect, toType, make, fromJsonString, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { mapEffect, map as map$1, toAsyncIterableWith } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { NoContent, isNoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { isObjects } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaAST.mjs';

const compiledEndpoints = /* @__PURE__ */ new WeakMap();
const JsonInput = fromJsonString(Unknown);
class ReturnedRpcError extends Error {
  constructor(type, message, data) {
    super(message);
    this.type = type;
    this.data = data;
  }
}
const makeStreams = fn("Plugin.Event.makeStreams")(function* () {
  const context$1 = yield* context();
  const subscriptions = /* @__PURE__ */ new Set();
  yield* addFinalizer(() => promise(() => Promise.all(Array.from(subscriptions, (close) => close()))));
  return ((stream, options) => ({
    [Symbol.asyncIterator]() {
      const iterator = toAsyncIterableWith(stream, context$1)[Symbol.asyncIterator]();
      const close = () => {
        subscriptions.delete(close);
        options?.signal?.removeEventListener("abort", abort);
        return iterator.return?.() ?? Promise.resolve({ done: true, value: void 0 });
      };
      const abort = () => {
        void close();
      };
      subscriptions.add(close);
      options?.signal?.addEventListener("abort", abort, { once: true });
      if (options?.signal?.aborted) abort();
      return {
        next: () => iterator.next().then(
          (result) => result.done ? close().then(() => result) : result,
          (error) => close().then(() => Promise.reject(error))
        ),
        return: close
      };
    }
  }));
});
const rpcFromEffect = fn("Plugin.Rpc.fromEffect")(function* (host, streams) {
  const context$1 = yield* context();
  const run = runPromiseWith(context$1);
  const client = (definition) => {
    const local = host(definition);
    const subscribe = (name, options) => streams(local.events.subscribe(name), options);
    return Object.assign(
      Object.fromEntries(
        Object.keys(definition.methods).map((name) => [
          name,
          (input, options) => {
            const method = local[name];
            return run(method(input), { signal: options?.signal });
          }
        ])
      ),
      {
        events: {
          subscribe,
          on: (name, handler, options) => {
            const controller = new AbortController();
            const signal = options?.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal;
            void (async () => {
              for await (const event of subscribe(name, { signal })) await handler(event);
            })().catch((error) => run(logError(error)));
            return () => controller.abort();
          }
        }
      }
    );
  };
  const register = (definition, handlers) => run(
    host.register(
      definition,
      // SAFETY: Each entry preserves its definition key; Core restores that method's erased schema and error types.
      // oxlint-disable-next-line typescript-eslint/no-unsafe-type-assertion
      Object.fromEntries(
        Object.entries(handlers).map(([name, handler]) => [
          name,
          (input, context2) => tryPromise({
            try: (signal) => {
              return Reflect.apply(handler, void 0, [
                input,
                {
                  signal,
                  error: (type, message, data) => new ReturnedRpcError(type, message, data)
                }
              ]);
            },
            catch: (error) => hostRpcError(context2, error)
          }).pipe(
            flatMap(
              (result) => result instanceof ReturnedRpcError ? fail(hostRpcError(context2, result)) : succeed(result)
            )
          )
        ])
      )
    )
  ).then((registration) => ({
    dispose: () => run(registration.dispose),
    events: { emit: (...args) => run(registration.events.emit(...args)) }
  }));
  return Object.assign(client, { register });
});
function hostRpcError(context, error) {
  if (!(error instanceof ReturnedRpcError)) return error;
  return context.error(error.type, error.message, error.data);
}
function compileEndpoint(endpoint) {
  const cached = compiledEndpoints.get(endpoint);
  if (cached) return cached;
  const payloadSchemas = Array.from(endpoint.payload.values()).flatMap(({ schemas }) => schemas);
  const successSchemas = Array.from(endpoint.success);
  if (payloadSchemas.length > 1 || successSchemas.length > 1) {
    throw new Error(`Unsupported API schema cardinality: ${endpoint.identifier}`);
  }
  const inputs = [
    endpoint.params,
    endpoint.query === void 0 ? void 0 : toType(endpoint.query),
    endpoint.headers,
    ...payloadSchemas
  ].filter((schema) => schema !== void 0);
  const success = successSchemas[0] ?? NoContent;
  const noContent = isNoContent(success.ast);
  const type = toType(success).ast;
  const data = isObjects(success.ast) ? success.ast.propertySignatures.find((property) => property.name === "data") : void 0;
  const output = !noContent && isObjects(type) && type.indexSignatures.length === 0 && type.propertySignatures.length === 1 && type.propertySignatures[0]?.name === "data" && data !== void 0 ? make(data.type) : success;
  const compiled = {
    decode: inputs.map((schema) => decodeUnknownEffect(schema)),
    encode: encodeUnknownEffect(output),
    noContent
  };
  compiledEndpoints.set(endpoint, compiled);
  return compiled;
}
function fromPromise(plugin) {
  return define({
    id: plugin.id,
    effect: (host) => gen(function* () {
      const [{ ClientApi }, { OpenCodeEvent }] = yield* promise(
        () => Promise.all([import('../../../protocol/src/client.mjs'), import('../../../protocol/src/groups/event.mjs')])
      );
      const encodeOpenCodeEvent = encodeUnknownEffect(OpenCodeEvent);
      const AgentEndpoints = ClientApi.groups["server.agent"].endpoints;
      const CommandEndpoints = ClientApi.groups["server.command"].endpoints;
      const CredentialEndpoints = ClientApi.groups["server.credential"].endpoints;
      const ExperimentalEndpoints = ClientApi.groups["server.experimental"].endpoints;
      const GenerateEndpoints = ClientApi.groups["server.generate"].endpoints;
      const IntegrationEndpoints = ClientApi.groups["server.integration"].endpoints;
      const McpEndpoints = ClientApi.groups["server.mcp"].endpoints;
      const ModelEndpoints = ClientApi.groups["server.model"].endpoints;
      const PluginEndpoints = ClientApi.groups["server.plugin"].endpoints;
      const PermissionEndpoints = ClientApi.groups["server.permission"].endpoints;
      const ProviderEndpoints = ClientApi.groups["server.provider"].endpoints;
      const ReferenceEndpoints = ClientApi.groups["server.reference"].endpoints;
      const SessionEndpoints = ClientApi.groups["server.session"].endpoints;
      const SkillEndpoints = ClientApi.groups["server.skill"].endpoints;
      const VcsEndpoints = ClientApi.groups["server.vcs"].endpoints;
      const WebSearchEndpoints = ClientApi.groups["server.websearch"].endpoints;
      const WorktreeEndpoints = ClientApi.groups["server.worktree"].endpoints;
      const runtime = yield* context();
      const streams = yield* makeStreams();
      const register = (effect) => runPromiseWith(runtime)(effect).then((registration) => ({
        dispose: () => runPromiseWith(runtime)(registration.dispose)
      }));
      const run = (effect) => runPromiseWith(runtime)(effect);
      const promiseExecutor = (execute) => (input, context) => runPromiseWith(runtime)(
        execute(input, {
          ...context,
          progress: (update) => promise(() => context.progress(update))
        }),
        { signal: context.signal }
      );
      const adaptToolHook = {
        "execute.before": (callback) => (event) => {
          const adapted = {
            ...event,
            info: event.info && { ...event.info, execute: promiseExecutor(event.info.execute) }
          };
          return tryPromise({
            try: () => Promise.resolve(callback(adapted)).then(() => {
              event.tool = adapted.tool;
              event.input = adapted.input;
            }),
            catch: toolError
          });
        },
        "execute.after": (callback) => (event) => {
          const adapted = {
            ...event,
            info: event.info && { ...event.info, execute: promiseExecutor(event.info.execute) }
          };
          return promise(
            () => Promise.resolve(callback(adapted)).then(() => {
              if (event.status === "completed" && adapted.status === "completed") event.result = adapted.result;
              if (event.status === "error" && adapted.status === "error") event.error = adapted.error;
            })
          );
        }
      };
      const adaptApiMethod = (endpoint, method) => {
        const compiled = compileEndpoint(endpoint);
        return ((input, options) => {
          if (options?.signal?.aborted) return Promise.reject(options.signal.reason);
          return runPromiseWith(runtime)(
            gen(function* () {
              const normalized = yield* encodeUnknownEffect(JsonInput)(input ?? {}).pipe(
                flatMap(decodeUnknownEffect(JsonInput))
              );
              const decoded = yield* forEach(compiled.decode, (decode) => decode(normalized));
              const result = yield* method(Object.assign({}, ...decoded));
              if (compiled.noContent) return void 0;
              return yield* compiled.encode(result);
            }),
            { signal: options?.signal }
          );
        });
      };
      const transform = (domain) => (callback) => register(
        domain.transform((editor) => {
          callback(editor);
        })
      );
      const context2 = {
        app: host.app,
        location: host.location,
        options: host.options,
        agent: {
          get: adaptApiMethod(AgentEndpoints["agent.get"], host.agent.get),
          list: adaptApiMethod(AgentEndpoints["agent.list"], host.agent.list),
          transform: transform(host.agent),
          reload: () => run(host.agent.reload())
        },
        aisdk: {
          hook: (name, callback, options) => register(
            host.aisdk.hook(name, (event) => promise(() => Promise.resolve(callback(event))), options)
          )
        },
        command: {
          list: adaptApiMethod(CommandEndpoints["command.list"], host.command.list),
          transform: (callback) => register(
            host.command.transform(
              (editor) => callback({
                add: (definition) => editor.add({
                  ...definition,
                  execute: (input) => tryPromise({ try: () => definition.execute(input), catch: (cause) => cause })
                })
              })
            )
          ),
          reload: () => run(host.command.reload())
        },
        credential: {
          activate: adaptApiMethod(CredentialEndpoints["credential.activate"], host.credential.activate)
        },
        event: {
          subscribe: (options) => streams(
            host.event.subscribe({ types: options?.types }).pipe(
              mapEffect((event) => encodeOpenCodeEvent(event)),
              map$1((event) => event)
            ),
            options
          )
        },
        experimental: {
          terminal: {
            read: adaptApiMethod(ExperimentalEndpoints["persistentPty.read"], host.experimental.terminal.read)
          },
          generate: {
            text: adaptApiMethod(GenerateEndpoints["generate.text"], host.experimental.generate.text),
            image: adaptApiMethod(GenerateEndpoints["generate.image"], host.experimental.generate.image),
            decisions: adaptApiMethod(GenerateEndpoints["generate.decisions"], host.experimental.generate.decisions)
          },
          artifact: {
            reload: () => run(host.experimental.artifact.reload()),
            transform: (callback) => register(
              host.experimental.artifact.transform((editor) => {
                callback({
                  add: (definition) => editor.add({
                    id: definition.id,
                    name: definition.name,
                    capabilities: definition.capabilities,
                    prompt: definition.prompt,
                    create: (input) => attempt((signal) => definition.create(input, { signal })),
                    read: (id) => attempt((signal) => definition.read(id, { signal })),
                    update: (id, input) => attempt((signal) => definition.update(id, input, { signal })),
                    delete: (id) => attempt((signal) => definition.delete(id, { signal }))
                  }),
                  remove: editor.remove,
                  default: editor.default
                });
              })
            )
          },
          automation: {
            create: adaptApiMethod(ExperimentalEndpoints["automation.create"], host.experimental.automation.create),
            list: adaptApiMethod(ExperimentalEndpoints["automation.list"], host.experimental.automation.list),
            delete: adaptApiMethod(ExperimentalEndpoints["automation.delete"], host.experimental.automation.delete)
          }
        },
        generate: {
          text: adaptApiMethod(GenerateEndpoints["generate.text"], host.generate.text)
        },
        model: {
          list: adaptApiMethod(ModelEndpoints["model.list"], host.model.list),
          default: adaptApiMethod(ModelEndpoints["model.default"], host.model.default),
          transform: transform(host.model),
          reload: () => run(host.model.reload())
        },
        provider: {
          list: adaptApiMethod(ProviderEndpoints["provider.list"], host.provider.list),
          get: adaptApiMethod(ProviderEndpoints["provider.get"], host.provider.get),
          transform: transform(host.provider),
          reload: () => run(host.provider.reload())
        },
        integration: {
          list: adaptApiMethod(IntegrationEndpoints["integration.list"], host.integration.list),
          get: adaptApiMethod(IntegrationEndpoints["integration.get"], host.integration.get),
          connect: {
            key: adaptApiMethod(IntegrationEndpoints["integration.connect.key"], host.integration.connect.key),
            external: adaptApiMethod(
              IntegrationEndpoints["integration.connect.external"],
              host.integration.connect.external
            )
          },
          oauth: {
            connect: adaptApiMethod(
              IntegrationEndpoints["integration.oauth.connect"],
              host.integration.oauth.connect
            ),
            status: adaptApiMethod(IntegrationEndpoints["integration.oauth.status"], host.integration.oauth.status),
            complete: adaptApiMethod(
              IntegrationEndpoints["integration.oauth.complete"],
              host.integration.oauth.complete
            ),
            cancel: adaptApiMethod(IntegrationEndpoints["integration.oauth.cancel"], host.integration.oauth.cancel)
          },
          command: {
            connect: adaptApiMethod(
              IntegrationEndpoints["integration.command.connect"],
              host.integration.command.connect
            ),
            status: adaptApiMethod(
              IntegrationEndpoints["integration.command.status"],
              host.integration.command.status
            ),
            cancel: adaptApiMethod(
              IntegrationEndpoints["integration.command.cancel"],
              host.integration.command.cancel
            )
          },
          transform: (callback) => register(
            host.integration.transform(
              (editor) => callback({
                list: editor.list,
                get: editor.get,
                update: editor.update,
                remove: editor.remove,
                method: {
                  list: editor.method.list,
                  update: (input) => {
                    if (!("authorize" in input)) return editor.method.update(input);
                    const refresh = input.refresh;
                    const revoke = input.revoke;
                    editor.method.update({
                      ...input,
                      authorize: (answer) => promise(() => input.authorize(answer)).pipe(
                        map((authorization) => {
                          if (authorization.mode === "code")
                            return {
                              ...authorization,
                              callback: (code) => promise(() => authorization.callback(code))
                            };
                          const submit = authorization.submit;
                          return {
                            ...authorization,
                            callback: promise(() => authorization.callback),
                            // A rejected paste keeps its own error, which the dialog shows as is.
                            submit: submit ? (redirect) => tryPromise({ try: () => submit(redirect), catch: (error) => error }) : void 0
                          };
                        })
                      ),
                      refresh: refresh === void 0 ? void 0 : (credential) => promise(() => refresh(credential)),
                      revoke: revoke === void 0 ? void 0 : (credential) => tryPromise({ try: () => revoke(credential), catch: (error) => error })
                    });
                  },
                  remove: editor.method.remove
                }
              })
            )
          ),
          reload: () => run(host.integration.reload()),
          connection: {
            active: (id) => runPromiseWith(runtime)(host.integration.connection.active(id)),
            resolve: (connection) => runPromiseWith(runtime)(host.integration.connection.resolve(connection)),
            status: (input) => run(host.integration.connection.status(input))
          }
        },
        mcp: {
          list: adaptApiMethod(McpEndpoints["mcp.list"], host.mcp.list),
          transform: transform(host.mcp),
          reload: () => run(host.mcp.reload())
        },
        permission: {
          hook: (name, callback) => register(host.permission.hook(name, (event) => promise(() => Promise.resolve(callback(event))))),
          list: adaptApiMethod(PermissionEndpoints["session.permission.list"], host.permission.list),
          get: adaptApiMethod(PermissionEndpoints["session.permission.get"], host.permission.get),
          reply: adaptApiMethod(PermissionEndpoints["session.permission.reply"], host.permission.reply),
          assert: (input) => run(decodeUnknownEffect(AssertInput)(input).pipe(flatMap(host.permission.assert)))
        },
        plugin: {
          list: adaptApiMethod(PluginEndpoints["plugin.list"], host.plugin.list)
        },
        reference: {
          list: adaptApiMethod(ReferenceEndpoints["reference.list"], host.reference.list),
          transform: transform(host.reference),
          reload: () => run(host.reference.reload())
        },
        rpc: yield* rpcFromEffect(host.rpc, streams),
        skill: {
          list: adaptApiMethod(SkillEndpoints["skill.list"], host.skill.list),
          transform: transform(host.skill),
          reload: () => run(host.skill.reload())
        },
        storage: {
          get: (key) => run(host.storage.get(key)),
          set: (key, value) => run(host.storage.set(key, value)),
          remove: (key) => run(host.storage.remove(key)),
          scan: (options) => run(host.storage.scan(options))
        },
        tool: {
          reload: () => run(host.tool.reload()),
          list: () => run(host.tool.list()).then(
            (tools) => tools.map((tool) => ({ ...tool, execute: promiseExecutor(tool.execute) }))
          ),
          transform: (callback) => register(
            host.tool.transform(
              (editor) => callback({
                list: () => editor.list().map((tool) => ({ ...tool, execute: promiseExecutor(tool.execute) })),
                get: (id) => {
                  const tool = editor.get(id);
                  return tool ? { ...tool, execute: promiseExecutor(tool.execute) } : void 0;
                },
                namespace: editor.namespace,
                add: (tool) => editor.add({
                  ...tool,
                  execute: (input, context) => executePromiseTool(tool, input, context)
                }),
                update: (id, update) => editor.update(id, (tool) => {
                  const value = {
                    ...tool,
                    execute: promiseExecutor(tool.execute)
                  };
                  update(value);
                  Object.assign(tool, value, {
                    output: value.output,
                    freeform: value.freeform,
                    options: value.options,
                    execute: (input, context) => executePromiseTool(value, input, context)
                  });
                }),
                remove: editor.remove
              })
            )
          ),
          hook: (name, callback) => register(host.tool.hook(name, adaptToolHook[name](callback)))
        },
        vcs: {
          get: adaptApiMethod(VcsEndpoints["vcs.get"], host.vcs.get),
          base: adaptApiMethod(VcsEndpoints["vcs.base"], host.vcs.base),
          branch: {
            list: adaptApiMethod(VcsEndpoints["vcs.branch.list"], host.vcs.branch.list)
          },
          status: adaptApiMethod(VcsEndpoints["vcs.status"], host.vcs.status),
          diff: adaptApiMethod(VcsEndpoints["vcs.diff"], host.vcs.diff),
          reload: () => run(host.vcs.reload()),
          transform: (callback) => register(
            host.vcs.transform((editor) => {
              callback({
                add: (definition) => {
                  const init = definition.init?.bind(definition);
                  const base = definition.base?.bind(definition);
                  editor.add({
                    id: definition.id,
                    name: definition.name,
                    init: init ? (input) => attempt((signal) => init(input, { signal })) : void 0,
                    info: (input) => attempt((signal) => definition.info(input, { signal })),
                    base: base ? (input) => attempt((signal) => base(input, { signal })) : void 0,
                    branches: (input) => attempt((signal) => definition.branches(input, { signal })),
                    status: (input) => attempt((signal) => definition.status(input, { signal })),
                    diff: (input) => attempt((signal) => definition.diff(input, { signal }))
                  });
                },
                default: editor.default
              });
            })
          )
        },
        websearch: {
          providers: adaptApiMethod(WebSearchEndpoints["websearch.providers"], host.websearch.providers),
          query: adaptApiMethod(WebSearchEndpoints["websearch.query"], host.websearch.query),
          reload: () => run(host.websearch.reload()),
          transform: (callback) => register(
            host.websearch.transform((editor) => {
              callback({
                add: (definition) => editor.add({
                  id: definition.id,
                  name: definition.name,
                  execute: (input) => attempt((signal) => definition.execute(input, { signal }))
                }),
                default: editor.default
              });
            })
          )
        },
        worktree: {
          list: adaptApiMethod(WorktreeEndpoints["worktree.list"], host.worktree.list),
          create: adaptApiMethod(WorktreeEndpoints["worktree.create"], host.worktree.create),
          remove: adaptApiMethod(WorktreeEndpoints["worktree.remove"], host.worktree.remove),
          refresh: adaptApiMethod(WorktreeEndpoints["worktree.refresh"], host.worktree.refresh),
          reload: () => run(host.worktree.reload()),
          transform: (callback) => register(
            host.worktree.transform(
              (editor) => callback({
                add: (definition) => editor.add({
                  id: definition.id,
                  create: (input) => attempt((signal) => definition.create(input, { signal })),
                  remove: (input) => attempt((signal) => definition.remove(input, { signal })),
                  list: (directory) => attempt((signal) => definition.list(directory, { signal }))
                })
              })
            )
          )
        },
        session: {
          hook: (name, callback, options) => register(
            host.session.hook(name, (event) => promise(() => Promise.resolve(callback(event))), options)
          ),
          list: adaptApiMethod(SessionEndpoints["session.list"], host.session.list),
          create: adaptApiMethod(SessionEndpoints["session.create"], host.session.create),
          get: adaptApiMethod(SessionEndpoints["session.get"], host.session.get),
          remove: adaptApiMethod(SessionEndpoints["session.remove"], host.session.remove),
          switchAgent: adaptApiMethod(SessionEndpoints["session.switchAgent"], host.session.switchAgent),
          switchModel: adaptApiMethod(SessionEndpoints["session.switchModel"], host.session.switchModel),
          prompt: adaptApiMethod(SessionEndpoints["session.prompt"], host.session.prompt),
          generate: adaptApiMethod(SessionEndpoints["session.generate"], host.session.generate),
          command: adaptApiMethod(SessionEndpoints["session.command"], host.session.command),
          compact: adaptApiMethod(SessionEndpoints["session.compact"], host.session.compact),
          synthetic: adaptApiMethod(SessionEndpoints["session.synthetic"], host.session.synthetic),
          interrupt: adaptApiMethod(SessionEndpoints["session.interrupt"], host.session.interrupt),
          update: adaptApiMethod(SessionEndpoints["session.update"], host.session.update),
          move: adaptApiMethod(SessionEndpoints["session.move"], host.session.move),
          wait: adaptApiMethod(SessionEndpoints["session.wait"], host.session.wait),
          context: adaptApiMethod(SessionEndpoints["session.context"], host.session.context),
          instructions: {
            entry: {
              list: adaptApiMethod(
                SessionEndpoints["session.instructions.entry.list"],
                host.session.instructions.entry.list
              ),
              put: adaptApiMethod(
                SessionEndpoints["session.instructions.entry.put"],
                host.session.instructions.entry.put
              ),
              remove: adaptApiMethod(
                SessionEndpoints["session.instructions.entry.remove"],
                host.session.instructions.entry.remove
              )
            }
          }
        },
        shell: {
          hook: (name, callback) => register(host.shell.hook(name, (event) => promise(() => Promise.resolve(callback(event)))))
        }
      };
      yield* acquireRelease(
        promise(() => Promise.resolve(plugin.setup(context2))),
        // JavaScript plugins may return anything, such as a v1-style hooks object; only a function is a cleanup.
        (cleanup) => typeof cleanup === "function" ? promise(() => Promise.resolve(cleanup())) : void_
      );
    })
  });
}
function attempt(evaluate) {
  return tryPromise({ try: evaluate, catch: (cause) => cause });
}
const toolError = (error) => error instanceof Error$1 ? error : new Error$1({ message: error instanceof Error ? error.message : String(error), error });
const executePromiseTool = (tool, input, context) => tryPromise({
  try: (interrupted) => {
    const stopped = new AbortController();
    const finished = new AbortController();
    const signal = AbortSignal.any([interrupted, stopped.signal]);
    const { cancel, ...rest } = context;
    let listening = false;
    const listen = () => {
      if (listening || !cancel) return;
      listening = true;
      runPromise(cancel, { signal: AbortSignal.any([interrupted, finished.signal]) }).then(
        () => stopped.abort(),
        () => {
        }
      );
    };
    return Promise.resolve(
      tool.execute(input, {
        ...rest,
        get signal() {
          listen();
          return signal;
        },
        progress: (update) => runPromise(context.progress(update), { signal: interrupted })
      })
    ).finally(() => finished.abort());
  },
  catch: toolError
});

export { fromPromise };
