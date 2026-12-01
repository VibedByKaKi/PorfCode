import * as ACPService from "./service.mjs";
import { ID } from '../../../schema/src/project.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { ListCursor } from '../../../schema/src/session.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { withTimestampedFallback } from '../../../util/src/session-title-fallback.mjs';
import { OPENCODE_VERSION as version } from '../version.mjs';
import { parse as parse$1, ChildSessionUpdates } from './capabilities.mjs';
import { MetaKey } from './child.mjs';
import { decodeSessionID, classify } from './client.mjs';
import { configOptions, resolveChange } from './config-option.mjs';
import { parse, activate, parseCwd, list, grant } from './directories.mjs';
import { SessionDirectoryMismatchError, InvalidConfigOptionError, UnknownAuthMethodError, InvalidRequestError } from './error.mjs';
import { history } from './replay.mjs';
import { fnUntraced, catch as catch_, logWarning, suspend, flatMap, catchTag, void as void_, andThen, map, onError, catchTags } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { get, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { decodeSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { formatIso, toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';

const AuthMethodID = "opencode-login";
function make(input) {
  const currentOptions = fnUntraced(function* (attached) {
    return configOptions(yield* input.catalog.get(attached.cwd), yield* get(attached.selection));
  });
  const withReload = (attached, attempt) => {
    const retry = () => input.catalog.reload(attached.cwd).pipe(andThen(attempt));
    return attempt.pipe(
      catchTags({ ACPInvalidModelError: retry, ACPInvalidModeError: retry, ACPInvalidEffortError: retry })
    );
  };
  const select = fnUntraced(function* (attached, configId, value) {
    const change = yield* resolveChange(
      yield* input.catalog.get(attached.cwd),
      yield* get(attached.selection),
      configId,
      value
    );
    yield* input.sessions.select(attached, change);
  });
  const getSession = fnUntraced(function* (sessionId, cwd) {
    const sessionID = yield* decodeSessionID(sessionId);
    const session = yield* input.client.session.get({ sessionID }).pipe(catch_(classify));
    if (FSUtil.resolve(cwd) === FSUtil.resolve(session.location.directory)) return session;
    const location = yield* input.client.location.get({ location: { directory: AbsolutePath.make(cwd) } }).pipe(catch_(classify));
    if (location.project.id !== ID.global && location.project.id === session.projectID) return session;
    return yield* new SessionDirectoryMismatchError({
      sessionId,
      cwd,
      directory: session.location.directory
    });
  });
  const unprompted = /* @__PURE__ */ new Set();
  const discardUnprompted = fnUntraced(
    function* (sessionId) {
      if (!unprompted.delete(sessionId)) return;
      const sessionID = yield* decodeSessionID(sessionId);
      const messages = yield* input.client.message.list({ sessionID, limit: 1 });
      if (messages.data.length === 0) yield* input.client.session.remove({ sessionID });
    },
    catch_((error) => logWarning("ACP could not remove an unused session", error))
  );
  return {
    initialize: fnUntraced(function* (params) {
      yield* set(input.capabilities, parse$1(params.clientCapabilities));
      const authMethod = {
        description: "Run `opencode auth login` in the terminal",
        name: "Login with opencode",
        id: AuthMethodID,
        ...params.clientCapabilities?.auth?.terminal ? { type: "terminal", args: ["--login"] } : {}
      };
      if (params.clientCapabilities?._meta?.["terminal-auth"] === true) {
        authMethod._meta = {
          "terminal-auth": { command: "opencode", args: ["auth", "login"], label: "OpenCode Login" }
        };
      }
      return {
        protocolVersion: 1,
        agentCapabilities: {
          loadSession: true,
          mcpCapabilities: { http: true, sse: false },
          promptCapabilities: { embeddedContext: true, image: true },
          sessionCapabilities: { additionalDirectories: {}, close: {}, delete: {}, fork: {}, list: {}, resume: {} },
          _meta: { [ChildSessionUpdates]: true }
        },
        authMethods: [authMethod],
        _meta: { steering: { supported: true } },
        agentInfo: { name: "OpenCode", version: version }
      };
    }),
    authenticate: fnUntraced(function* (params) {
      if (params.methodId !== AuthMethodID)
        return yield* new UnknownAuthMethodError({ methodId: params.methodId });
      return {};
    }),
    newSession: fnUntraced(function* (params) {
      const directories = yield* parse(params.cwd, params.additionalDirectories);
      const mcpServers = yield* supportedMcpServers(params.mcpServers);
      yield* input.catalog.get(params.cwd);
      const created = yield* input.client.session.create({ location: { directory: AbsolutePath.make(params.cwd) }, ...grant(directories) }).pipe(catch_(classify));
      const attachment = yield* input.sessions.attach(created, params.cwd, mcpServers);
      unprompted.add(attachment.attached.id);
      return { sessionId: attachment.attached.id, configOptions: attachment.configOptions };
    }),
    loadSession: fnUntraced(function* (params) {
      const directories = yield* parse(params.cwd, params.additionalDirectories);
      const mcpServers = yield* supportedMcpServers(params.mcpServers);
      const session = yield* getSession(params.sessionId, params.cwd);
      yield* activate(input.client, session, directories);
      const attachment = yield* input.sessions.attach(session, session.location.directory, mcpServers);
      return yield* history(
        input.client,
        input.connection,
        attachment.attached,
        yield* get(input.capabilities)
      ).pipe(
        andThen(currentOptions(attachment.attached)),
        map((configOptions2) => ({ configOptions: configOptions2 })),
        onError(() => input.sessions.release(attachment.attached))
      );
    }),
    listSessions: fnUntraced(function* (params) {
      const page = yield* input.client.session.list({
        ...params.cwd !== void 0 && params.cwd !== null ? { directory: yield* parseCwd(params.cwd) } : {},
        order: "desc",
        limit: 100,
        ...params.cursor ? { cursor: decodeSync(ListCursor)(params.cursor) } : {}
      }).pipe(catch_(classify));
      return {
        sessions: page.data.map((session) => {
          const additionalDirectories = list(session);
          return {
            sessionId: session.id,
            cwd: session.location.directory,
            ...additionalDirectories.length > 0 ? { additionalDirectories } : {},
            title: withTimestampedFallback({
              ...session,
              time: { created: toEpochMillis(session.time.created) }
            }),
            updatedAt: formatIso(session.time.updated),
            ...session.parentID ? {
              _meta: {
                [MetaKey]: {
                  id: session.id,
                  parentID: session.parentID,
                  ...session.title ? { title: session.title } : {}
                }
              }
            } : {}
          };
        }),
        ...page.cursor.next ? { nextCursor: page.cursor.next } : {}
      };
    }),
    deleteSession: fnUntraced(function* (params) {
      unprompted.delete(params.sessionId);
      yield* input.turn.cancel({ sessionId: params.sessionId });
      yield* decodeSessionID(params.sessionId).pipe(
        flatMap((sessionID) => input.client.session.remove({ sessionID })),
        catchTag(["ACPInvalidRequestError", "SessionNotFoundError"], () => void_),
        catch_(classify)
      );
      yield* input.sessions.detach(params.sessionId);
      return {};
    }),
    resumeSession: fnUntraced(function* (params) {
      const directories = yield* parse(params.cwd, params.additionalDirectories);
      const mcpServers = yield* supportedMcpServers(params.mcpServers);
      const session = yield* getSession(params.sessionId, params.cwd);
      yield* activate(input.client, session, directories);
      const attachment = yield* input.sessions.attach(session, session.location.directory, mcpServers);
      return { configOptions: attachment.configOptions };
    }),
    closeSession: fnUntraced(function* (params) {
      yield* input.turn.close(params.sessionId);
      yield* input.sessions.detach(params.sessionId);
      yield* discardUnprompted(params.sessionId);
      return {};
    }),
    forkSession: fnUntraced(function* (params) {
      const directories = yield* parse(params.cwd, params.additionalDirectories);
      const mcpServers = yield* supportedMcpServers(params.mcpServers);
      const session = yield* getSession(params.sessionId, params.cwd);
      const forked = yield* input.client.session.fork({ sessionID: session.id }).pipe(catch_(classify));
      yield* activate(input.client, forked, directories);
      const attachment = yield* input.sessions.attach(forked, forked.location.directory, mcpServers);
      return { sessionId: attachment.attached.id, configOptions: attachment.configOptions };
    }),
    setSessionConfigOption: fnUntraced(function* (params) {
      const attached = yield* input.sessions.require(params.sessionId);
      const value = params.value;
      if (typeof value !== "string") return yield* new InvalidConfigOptionError({ configId: params.configId });
      yield* withReload(attached, select(attached, params.configId, value));
      return { configOptions: yield* currentOptions(attached) };
    }),
    setSessionMode: fnUntraced(function* (params) {
      const attached = yield* input.sessions.require(params.sessionId);
      yield* withReload(attached, select(attached, "mode", params.modeId));
      return {};
    }),
    prompt: (params, signal) => suspend(() => {
      unprompted.delete(params.sessionId);
      return input.turn.prompt(params, signal);
    }),
    steer: input.turn.steer,
    cancel: input.turn.cancel
  };
}
const supportedMcpServers = fnUntraced(function* (servers = []) {
  const supported = servers.filter(
    (server) => !("type" in server) || server.type === "http"
  );
  if (supported.length < servers.length)
    return yield* new InvalidRequestError({
      message: "Only stdio and HTTP MCP servers are supported",
      field: "mcpServers"
    });
  return supported;
});

export { make };
