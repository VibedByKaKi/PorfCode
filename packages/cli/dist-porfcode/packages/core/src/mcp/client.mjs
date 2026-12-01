import * as McpClient from "./client.mjs";
import { pathToFileURL } from 'node:url';
import { StreamableHTTPClientTransport } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/index.mjs';
import { SkillsClient, SkillVerificationError } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/ext/skills/index.mjs';
import '../../../schema/src/config/mcp.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { codecFor } from '../tool/runtime.mjs';
import { make, resolveCwd } from './stdio.mjs';
import { dialUrl } from './target.mjs';
import { EventStreamTerminatedError, reopen, EventStreamRejectedError } from './event-stream.mjs';
import { NeedsAuthError, ConnectError, SkillMismatchError, SessionExpiredError } from './errors.mjs';
import { t as Client, s as UnauthorizedError, R as InsufficientScopeError } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs';
import { SKILLS_EXTENSION_ID } from '../../../../node_modules/.bun/@modelcontextprotocol_core@2.4.0/node_modules/@modelcontextprotocol/core/dist/ext/skills/index.mjs';
import { Nt as SdkError, Pt as SdkErrorCode, Ft as SdkHttpError, Y as ProtocolError, Z as UnsupportedProtocolVersionError, It as OAuthError, Lt as OAuthErrorCode } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/src-CeKsbNLO.mjs';
import { Struct, String as String$1, Record, Unknown, NonEmptyArray, optional, toStandardSchemaV1, Int, isGreaterThan, Boolean as Boolean$1, withDecodingDefault, Json, isPattern, decodeUnknownOption, Array as ArraySchema, Union, NullOr, fromJsonString, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fnUntraced, context, logWarning, tryPromise, onError, promise, ignore, gen, catchIf, catch as catch_, fail as fail$1, flatMap, exit, addFinalizer, timeoutOrElse, tapError, andThen, forever, forkScoped, acquireRelease, sync, tap, scoped, retry, succeed, as, runForkWith, runPromiseWith, mapError, map, forEach, suspend, timeout, matchEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { millis, toMillis, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { failCauseUnsafe, sliding, offerUnsafe, take, offer, fail as fail$2, end } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { fail, squash } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { isSuccess } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { isNone, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { setInputType, while as while_, max, exponential, recurs } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { callback, filterEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { isPlatformError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';

const DEFAULT_STARTUP_TIMEOUT = 3e4;
const DEFAULT_CATALOG_TIMEOUT = 3e4;
const DEFAULT_EXECUTION_TIMEOUT = 12 * 60 * 60 * 1e3;
const ATTACHED_EXECUTION_TIMEOUT = 10 * 60 * 1e3;
const TERMINATE_TIMEOUT = 1e3;
const PROBE_TIMEOUT = 5e3;
const HEADER_MISMATCH = -32020;
const toError = (error) => error instanceof Error ? error : new Error(String(error));
const describe = (error) => {
  if (!(error instanceof Error)) return String(error);
  const detail = error instanceof SdkHttpError ? `HTTP ${error.status}` : !(error instanceof SdkError) && "code" in error && typeof error.code === "string" ? error.code : void 0;
  return detail && !error.message.includes(detail) ? `${error.message} (${detail})` : error.message;
};
const isTransient = (error) => error instanceof SdkHttpError ? error.status === 408 || error.status === 429 || error.status >= 500 && error.status !== 501 : error instanceof TypeError && "code" in error;
const EVENTS = "io.modelcontextprotocol/events";
const SUBSCRIPTION_ID = "io.modelcontextprotocol/subscriptionId";
const MISSED_HEARTBEATS = 3;
const UNGRANTED_SILENCE = seconds(30 * MISSED_HEARTBEATS);
const EVENT_LIST_PAGES = 100;
const REPLAY_LIMIT_MS = 60 * 60 * 1e3;
const EventType = Struct({
  name: String$1,
  description: optional(String$1),
  /** Any of "poll", "push" and "webhook"; modes added later pass through. */
  delivery: NonEmptyArray(String$1),
  inputSchema: Record(String$1, Unknown),
  payloadSchema: Record(String$1, Unknown)
});
const EventError = Struct({
  code: Int,
  message: String$1,
  data: optional(Record(String$1, Json))
});
const Cursor = NullOr(String$1).pipe(withDecodingDefault(succeed(null)));
const Subscription = Struct({ [SUBSCRIPTION_ID]: Union([String$1, Int]) });
const Subscribed = { _meta: Subscription };
const EventList = toStandardSchemaV1(
  Struct({ events: ArraySchema(Unknown), nextCursor: optional(String$1) })
);
const decodeEventType = decodeUnknownOption(EventType);
const ISO_8601 = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-](0\d|1[0-4]):[0-5]\d)$/;
const AnyValue = toStandardSchemaV1(Unknown);
const ActiveNotification = toStandardSchemaV1(
  Struct({
    cursor: Cursor,
    truncated: Boolean$1.pipe(withDecodingDefault(succeed(false))),
    heartbeatMs: Int.check(isGreaterThan(0)),
    ...Subscribed
  })
);
const EventNotification = toStandardSchemaV1(
  Struct({
    eventId: String$1,
    name: String$1,
    timestamp: String$1.check(isPattern(ISO_8601)),
    data: Record(String$1, Json),
    cursor: Cursor,
    ...Subscribed
  })
);
const HeartbeatNotification = toStandardSchemaV1(Struct({ cursor: Cursor, ...Subscribed }));
const ErrorNotification = toStandardSchemaV1(Struct({ error: EventError, ...Subscribed }));
const EVENT_STREAM_REJECTED = /* @__PURE__ */ new Set([-32601, -32602, -32023, -32024, -32026]);
const connect = fnUntraced(function* (options) {
  const server = options.server;
  const target = options.target;
  const elicitation = options.elicitation;
  const timeout$1 = target.type === "attached" ? { execution: ATTACHED_EXECUTION_TIMEOUT } : target.config.timeout;
  const protocol = target.type === "attached" ? target.protocol ?? "legacy" : target.config.protocol ?? "auto";
  const changed = { tools: () => {
  }, prompts: () => {
  }, resources: () => {
  } };
  const listChanged = (key) => ({
    autoRefresh: false,
    debounceMs: 0,
    onChanged: () => changed[key]()
  });
  const callers = /* @__PURE__ */ new WeakMap();
  const claim = (signal, input) => {
    if (input.elicitation) callers.set(signal, input.elicitation);
    return signal;
  };
  const streams = /* @__PURE__ */ new Map();
  let lastError;
  const explain = (error2) => error2 instanceof SdkError && error2.code === SdkErrorCode.ConnectionClosed && lastError ? `${describe(error2)}: ${lastError}` : describe(error2);
  const retrying = (what, effect, deadline = Infinity) => retry(
    effect,
    max([exponential("250 millis", 4), recurs(2)]).pipe(
      setInputType(),
      while_(
        ({ input, now, duration }) => !isTransient(input) || now + toMillis(duration) >= deadline ? succeed(false) : logWarning(`retrying ${what}`, { server, error: describe(input) }).pipe(as(true))
      )
    )
  );
  const initialize = fnUntraced(function* (transport, protocol2, startup = timeout$1?.startup ?? DEFAULT_STARTUP_TIMEOUT) {
    const context$1 = yield* context();
    const runFork = runForkWith(context$1);
    const runPromise = runPromiseWith(context$1);
    const client = new Client(options.clientInfo ?? { name: "opencode", version: "unknown" }, {
      capabilities: {
        ...elicitation ? { elicitation: { form: {}, url: {} } } : {},
        // Legacy era only: roots are deprecated as of 2026-07-28 and modern servers cannot request them.
        // Some legacy servers refuse to run without one (https://github.com/anomalyco/opencode/issues/2308).
        ...options.roots === false ? {} : { roots: {} },
        ...options.events || options.skills ? {
          extensions: {
            ...options.events ? { [EVENTS]: {} } : {},
            ...options.skills ? { [SKILLS_EXTENSION_ID]: {} } : {}
          }
        } : {}
      },
      versionNegotiation: negotiation(protocol2, timeout$1?.startup ?? DEFAULT_STARTUP_TIMEOUT),
      listChanged: {
        tools: listChanged("tools"),
        prompts: listChanged("prompts"),
        resources: listChanged("resources")
      }
    });
    client.onerror = (error2) => {
      if (error2.name === "AbortError") return;
      lastError = describe(error2);
      runFork(logWarning("mcp transport error", { server, error: lastError }));
    };
    if (options.roots !== false)
      client.setRequestHandler("roots/list", () => ({ roots: [{ uri: pathToFileURL(options.directory).href }] }));
    if (options.events) {
      const opened = (meta) => streams.get(String(meta[SUBSCRIPTION_ID]));
      const deliver = (meta, message) => {
        const open = opened(meta);
        if (!open) return;
        offerUnsafe(open.heard, void 0);
        offerUnsafe(open.queue, message);
      };
      client.setNotificationHandler("notifications/events/active", { params: ActiveNotification }, (params) => {
        const { _meta, heartbeatMs, ...active } = params;
        const open = opened(_meta);
        if (open) open.silence = millis(heartbeatMs * MISSED_HEARTBEATS);
        deliver(_meta, { type: "active", ...active });
      });
      client.setNotificationHandler(
        "notifications/events/event",
        { params: EventNotification },
        ({ _meta, ...event }) => deliver(_meta, { type: "event", ...event })
      );
      client.setNotificationHandler(
        "notifications/events/heartbeat",
        { params: HeartbeatNotification },
        (params) => deliver(params._meta, { type: "heartbeat", cursor: params.cursor })
      );
      client.setNotificationHandler(
        "notifications/events/error",
        { params: ErrorNotification },
        (params) => deliver(params._meta, { type: "error", error: params.error })
      );
      client.setNotificationHandler("notifications/events/terminated", { params: ErrorNotification }, (params) => {
        const open = opened(params._meta);
        if (open)
          failCauseUnsafe(open.queue, fail(new EventStreamTerminatedError({ server, ...params.error })));
      });
    }
    if (elicitation) {
      client.setRequestHandler("elicitation/create", (request, ctx) => {
        const origin = ctx.mcpReq.origin?.options?.signal;
        const create = (origin && callers.get(origin)) ?? elicitation.create;
        return runPromise(create({ server, params: request.params, signal: ctx.mcpReq.signal }));
      });
      client.setNotificationHandler(
        "notifications/elicitation/complete",
        (notification) => runPromise(elicitation.complete({ server, elicitationID: notification.params.elicitationId }))
      );
    }
    yield* tryPromise({
      try: (signal) => client.connect(transport, { timeout: startup, signal }),
      catch: (error2) => error2
    }).pipe(onError(() => promise(() => transport.close()).pipe(ignore)));
    return client;
  });
  const session = {
    reported: false
  };
  const failure = (error2) => {
    if (error2 instanceof SessionExpiredError) return error2;
    if (error2 instanceof UnauthorizedError || error2 instanceof SdkHttpError && error2.code === SdkErrorCode.ClientHttpAuthentication)
      return new NeedsAuthError({ server, message: describe(error2) });
    if (!(error2 instanceof SdkHttpError) || session.transport?.sessionId === void 0) return new Error(explain(error2));
    const body = typeof error2.data.text === "string" ? error2.data.text : "";
    const expired = error2.status === 404 && isNone(decodeMethodNotFound(body)) || error2.status === 400 && body.includes("Bad Request: Server not initialized");
    if (!expired) return new Error(explain(error2));
    if (!session.reported) {
      session.reported = true;
      session.expired?.();
    }
    return new SessionExpiredError({ server });
  };
  const exit$1 = yield* gen(function* () {
    if (target.type === "attached") return yield* initialize(target.transport, protocol);
    if (target.type === "local") {
      const command = target.command;
      const spawn = (protocol2) => make({
        server,
        command,
        args: target.args,
        cwd: resolveCwd(options.directory, target.config.cwd),
        environment: {
          ...command === "opencode" ? { BUN_BE_BUN: "1" } : {},
          ...target.config.environment
        }
      }).pipe(flatMap((transport) => initialize(transport, protocol2)));
      return yield* spawn(protocol).pipe(
        catchIf(
          (error2) => protocol === "auto" && options.roots !== false && error2 instanceof SdkError && (error2.code === SdkErrorCode.ConnectionClosed || error2.code === SdkErrorCode.EraNegotiationFailed),
          () => spawn("legacy")
        )
      );
    }
    const { McpOAuth } = yield* promise(() => import('./oauth.mjs'));
    const fetch = yield* McpOAuth.loggedFetch({ server, directory: options.directory });
    const dialed = dialUrl(target.url, target.config.codemode);
    const open = fnUntraced(function* (url, protocol2, startup) {
      session.transport = new StreamableHTTPClientTransport(url, {
        requestInit: target.config.headers ? { headers: target.config.headers } : void 0,
        authProvider: options.authProvider,
        fetch
      });
      return yield* initialize(session.transport, protocol2, startup);
    });
    const deadline = (yield* currentTimeMillis) + (timeout$1?.startup ?? DEFAULT_STARTUP_TIMEOUT);
    const negotiate = (url) => open(url, protocol).pipe(
      catchIf(
        (error2) => protocol === "auto" && error2 instanceof SdkError && (error2.code === SdkErrorCode.RequestTimeout || error2 instanceof SdkHttpError && error2.code === SdkErrorCode.EraNegotiationFailed),
        (error2) => currentTimeMillis.pipe(
          flatMap((now) => now < deadline ? open(url, "legacy", deadline - now) : fail$1(error2))
        )
      )
    );
    return yield* retrying(
      "MCP connect",
      negotiate(dialed ?? target.url).pipe(
        catch_((error2) => {
          if (!dialed || !(error2 instanceof SdkHttpError) || error2.status !== 400 && error2.status !== 404)
            return fail$1(error2);
          return negotiate(target.url);
        })
      ),
      deadline
    );
  }).pipe(exit);
  if (isSuccess(exit$1)) {
    const client = exit$1.value;
    yield* addFinalizer(
      () => gen(function* () {
        const transport = session.transport;
        client.onerror = void 0;
        if (transport?.sessionId !== void 0 && !session.reported)
          yield* tryPromise({ try: () => transport.terminateSession(), catch: toError }).pipe(
            timeoutOrElse({
              duration: TERMINATE_TIMEOUT,
              orElse: () => fail$1(new Error(`Timed out after ${TERMINATE_TIMEOUT}ms`))
            }),
            tapError(
              (error2) => logWarning("failed to terminate MCP session", { server, error: error2.message })
            ),
            ignore
          );
        yield* tryPromise(() => client.close()).pipe(ignore);
      })
    );
    const catalog = { timeout: timeout$1?.catalog ?? DEFAULT_CATALOG_TIMEOUT };
    const listed = /* @__PURE__ */ new Map();
    const execution = timeout$1?.execution ?? DEFAULT_EXECUTION_TIMEOUT;
    const request = (what, run) => tryPromise({ try: run, catch: failure }).pipe(
      tapError((error2) => logWarning(`failed to ${what}`, { server, error: error2.message }))
    );
    const list = (what, run) => retrying(what, tryPromise({ try: run, catch: (error2) => error2 })).pipe(
      mapError(failure),
      tapError((error2) => logWarning(`failed to ${what}`, { server, error: error2.message }))
    );
    const advertised = (capability) => Boolean(client.getServerCapabilities()?.[capability]);
    let eventTypes = /* @__PURE__ */ new Map();
    const refresh = yield* make$1(1);
    const listEvents = fnUntraced(function* () {
      const events = [];
      let cursor;
      for (let page = 0; page < EVENT_LIST_PAGES; page++) {
        const result = yield* list(
          "list MCP events",
          (signal) => client.request({ method: "events/list", params: cursor === void 0 ? {} : { cursor } }, EventList, {
            ...catalog,
            signal
          })
        );
        events.push(...result.events);
        cursor = result.nextCursor;
        if (cursor === void 0) break;
      }
      if (cursor !== void 0)
        yield* logWarning("MCP event list has more pages than read", { server, pages: EVENT_LIST_PAGES });
      const known = /* @__PURE__ */ new Map();
      for (const raw of events) {
        const decoded = decodeEventType(raw);
        if (isNone(decoded)) {
          yield* logWarning("skipping malformed MCP event type", {
            server,
            event: isRecord(raw) ? raw.name : void 0
          });
          continue;
        }
        const event = decoded.value;
        const params = headerParams(event.inputSchema);
        if (typeof params === "string") {
          yield* logWarning("skipping MCP event type with an invalid x-mcp-header", {
            server,
            event: event.name,
            reason: params
          });
          continue;
        }
        const args = matcher(event.inputSchema);
        const data = matcher(event.payloadSchema);
        if (!args || !data) {
          yield* logWarning("skipping MCP event type with a schema that can't be checked", {
            server,
            event: event.name
          });
          continue;
        }
        known.set(event.name, { type: event, headers: params, arguments: args, data });
      }
      eventTypes = known;
      return Array.from(known.values(), (entry) => entry.type);
    }, refresh.withPermit);
    const checkEvent = fnUntraced(function* (input) {
      if (!eventTypes.has(input.name)) yield* listEvents();
      const known = eventTypes.get(input.name);
      const reject = (code, message) => new EventStreamRejectedError({ server, code, message });
      if (!known?.type.delivery.includes("push"))
        return yield* reject(-32023, `No push event type ${input.name} on MCP server ${server}`);
      if (!known.arguments(input.arguments ?? {}))
        return yield* reject(-32602, `Arguments for ${input.name} do not match its inputSchema`);
    });
    const skills = options.skills && advertised("resources") ? new SkillsClient(client, { skipInvalid: true }) : void 0;
    const connection = {
      modern: client.getProtocolEra() === "modern",
      protocolVersion: client.getNegotiatedProtocolVersion(),
      title: client.getServerVersion()?.title?.trim() || void 0,
      instructions: client.getInstructions()?.trim() || void 0,
      // Events are defined for 2026-07-28 only.
      events: options.events && client.getProtocolEra() === "modern" && client.getServerCapabilities()?.extensions?.[EVENTS] ? {
        list: listEvents,
        check: checkEvent,
        stream: (input) => callback(
          (queue) => gen(function* () {
            const stream = {
              queue,
              heard: yield* sliding(1),
              silence: UNGRANTED_SILENCE
            };
            yield* addFinalizer(
              () => sync(() => {
                for (const [id, open] of streams) if (open === stream) streams.delete(id);
              })
            );
            yield* suspend(() => take(stream.heard).pipe(timeout(stream.silence))).pipe(
              forever,
              catch_(
                () => fail$2(queue, new Error(`MCP server ${server} stopped sending event stream heartbeats`))
              ),
              forkScoped
            );
            const params = typeof input.cursor === "string" && input.maxAgeMs === void 0 ? { ...input, maxAgeMs: REPLAY_LIMIT_MS } : input;
            const request2 = tryPromise({
              try: (signal) => client.request({ method: "events/stream", params }, AnyValue, {
                signal,
                headers: paramHeaders(eventTypes.get(input.name)?.headers ?? [], input.arguments),
                timeout: Infinity,
                // Routes the stream's notifications, which can arrive before the request settles.
                onRequestId: (id) => streams.set(String(id), stream)
              }),
              catch: (error2) => error2
            });
            yield* checkEvent(input).pipe(
              andThen(
                request2.pipe(
                  catchIf(
                    (error2) => error2 instanceof ProtocolError && error2.code === HEADER_MISMATCH,
                    () => listEvents().pipe(andThen(request2))
                  )
                )
              ),
              mapError(
                (error2) => error2 instanceof EventStreamRejectedError ? error2 : error2 instanceof ProtocolError && EVENT_STREAM_REJECTED.has(error2.code) ? new EventStreamRejectedError({ server, code: error2.code, message: error2.message }) : failure(error2)
              ),
              tapError(
                (error2) => logWarning("failed to stream MCP events", { server, error: error2.message })
              ),
              matchEffect({
                onFailure: (error2) => fail$2(queue, error2),
                onSuccess: () => end(queue)
              }),
              forkScoped
            );
          })
        ).pipe(
          filterEffect(
            (message) => message.type !== "event" || message.name === input.name && eventTypes.get(input.name)?.data(message.data) === true ? succeed(true) : logWarning("dropping an MCP event that doesn't match its event type", {
              server,
              event: input.name,
              eventId: message.eventId
            }).pipe(as(false))
          )
        )
      } : void 0,
      skills: skills?.supported ? {
        list: () => list("list MCP skills", (signal) => skills.list({}, { ...catalog, signal })).pipe(
          tap(
            (result) => forEach(
              result.invalid,
              (entry) => logWarning("skipping invalid MCP skill", { server, uri: entry.uri, reason: entry.reason }),
              { discard: true }
            )
          ),
          map((result) => result.skills)
        ),
        read: (skill, ref) => tryPromise({
          try: (signal) => skills.read(skill, ref, { signal, timeout: execution }),
          catch: (error2) => error2 instanceof SkillVerificationError ? new SkillMismatchError({ uri: error2.uri, check: error2.reason, message: error2.message }) : failure(error2)
        }).pipe(
          tapError(
            (error2) => logWarning("failed to read MCP skill file", { server, error: error2.message })
          )
        ),
        get: (uri) => request("get MCP skill", (signal) => skills.get(uri, { signal, timeout: execution })).pipe(
          map((result) => result.skill)
        )
      } : void 0,
      // Tool lists skip the SDK response cache: it re-stringifies every list, and on the first tools/call
      // re-parses it and compiles an output validator for every listed tool. Each call passes its own
      // checked definition instead, so modern Mcp-Param-* header mirroring still sees the input schema.
      // Tools are relisted on connect, list_changed and a stale header declaration; the SDK cache never
      // relisted an expired list before a call either.
      tools: () => advertised("tools") ? list(
        "list MCP tools",
        (signal) => client.listTools(void 0, { ...catalog, cacheMode: "bypass", signal })
      ).pipe(
        // Our SDK patch leaves the listed tools unchecked, so one malformed tool doesn't fail the
        // whole list; each is checked here and copied, dropping fields of the wrong type.
        flatMap((result) => {
          const skipped = [];
          const tools = result.tools.flatMap((tool) => {
            const skip = (reason) => {
              skipped.push({ tool: isRecord(tool) ? tool.name : void 0, reason });
              return [];
            };
            if (!isRecord(tool)) return skip("not an object");
            if (typeof tool.name !== "string" || tool.name === "") return skip("name is not a non-empty string");
            if (!isRecord(tool.inputSchema)) return skip("inputSchema is not an object");
            if (tool.inputSchema.type !== void 0 && tool.inputSchema.type !== "object")
              return skip('inputSchema type is not "object"');
            const { properties, required, ...inputSchema } = tool.inputSchema;
            return [
              {
                name: tool.name,
                title: typeof tool.title === "string" ? tool.title : void 0,
                description: typeof tool.description === "string" ? tool.description : void 0,
                // Providers that check tool parameters against the JSON Schema metaschema reject the
                // whole request over a malformed top level. Nested property schemas are left as sent.
                inputSchema: {
                  ...inputSchema,
                  type: "object",
                  ...isRecord(properties) ? { properties } : {},
                  ...Array.isArray(required) && required.every((key) => typeof key === "string") ? { required } : {}
                },
                outputSchema: isRecord(tool.outputSchema) ? tool.outputSchema : void 0,
                annotations: isRecord(tool.annotations) ? tool.annotations : void 0,
                execution: isRecord(tool.execution) ? tool.execution : void 0,
                _meta: isRecord(tool._meta) ? tool._meta : void 0
              }
            ];
          });
          listed.clear();
          for (const tool of tools) listed.set(tool.name, tool);
          return forEach(
            skipped,
            (entry) => logWarning("skipping invalid MCP tool", { server, ...entry }),
            { discard: true }
          ).pipe(as(tools));
        })
      ) : succeed([]),
      prompts: () => advertised("prompts") ? list("list MCP prompts", (signal) => client.listPrompts(void 0, { ...catalog, signal })).pipe(
        map((r) => r.prompts)
      ) : succeed([]),
      resources: () => advertised("resources") ? list("list MCP resources", (signal) => client.listResources(void 0, { ...catalog, signal })).pipe(
        map((r) => r.resources)
      ) : succeed([]),
      resourceTemplates: () => advertised("resources") ? list(
        "list MCP resource templates",
        (signal) => client.listResourceTemplates(void 0, { ...catalog, signal })
      ).pipe(map((r) => r.resourceTemplates)) : succeed([]),
      readResource: (input) => {
        if (!advertised("resources")) return succeed(void 0);
        return request(
          "read MCP resource",
          (signal) => client.readResource({ uri: input.uri }, { signal: claim(signal, input), timeout: execution })
        );
      },
      prompt: (input) => request(
        "get MCP prompt",
        (signal) => client.getPrompt(
          { name: input.name, arguments: input.args ?? {} },
          { signal: claim(signal, input), timeout: execution }
        )
      ),
      callTool: (input) => {
        const call = tryPromise({
          try: (signal) => client.callTool(
            {
              name: input.name,
              arguments: input.args ?? {},
              ...input.sessionID === void 0 ? {} : { _meta: { "ai.opencode/sessionID": input.sessionID } }
            },
            {
              signal: claim(signal, input),
              timeout: execution,
              // Only asks for a progress token: progress on the response stream can keep proxies from closing it.
              // The SDK timeout does not reset on progress; execution is the hard wall.
              onprogress: () => {
              },
              // Always passed, even for a tool we haven't listed, so the SDK never falls back to listing
              // and caching the raw tools itself. Its types are narrower than what it reads (JSON values,
              // a string `$schema`); ours keep the server's values. Leaving out `outputSchema` skips the
              // SDK's output check: servers return results that miss or break their own schema (Zoom
              // answers a 204 with nothing), and failing the call would report a completed action as failed.
              toolDefinition: {
                ...listed.get(input.name) ?? { name: input.name, inputSchema: { type: "object" } },
                outputSchema: void 0
              }
            }
          ),
          catch: (error2) => error2
        });
        return call.pipe(
          catchIf(
            (error2) => connection.modern && error2 instanceof ProtocolError && error2.code === HEADER_MISMATCH,
            () => connection.tools().pipe(andThen(call))
          ),
          mapError(failure),
          tapError((error2) => logWarning("failed to call MCP tool", { server, error: error2.message })),
          map(toCallToolResult)
        );
      },
      onClose: (callback) => {
        client.onclose = () => callback(lastError ? `Connection closed: ${lastError}` : "Connection closed");
      },
      onSessionExpired: (callback) => {
        session.expired = callback;
      },
      onToolsChanged: (callback) => {
        changed.tools = callback;
      },
      onPromptsChanged: (callback) => {
        changed.prompts = callback;
      },
      onResourcesChanged: (callback) => {
        changed.resources = callback;
      }
    };
    const settings = client.getServerCapabilities()?.extensions?.[EVENTS];
    if (connection.events && isRecord(settings) && settings.listChanged === true) {
      const changed2 = yield* sliding(1);
      client.setNotificationHandler("notifications/events/list_changed", { params: AnyValue }, () => {
        offerUnsafe(changed2, void 0);
      });
      yield* take(changed2).pipe(andThen(listEvents()), ignore, forever, forkScoped);
      const filter = { eventsListChanged: true };
      yield* acquireRelease(
        tryPromise({
          try: (signal) => client.listen(filter, { timeout: catalog.timeout, signal }),
          catch: (error2) => error2
        }),
        (subscription) => sync(() => void subscription.close().catch(() => {
        })),
        // Opening waits for the server's ack; without this, closing the connection would wait for it too.
        { interruptible: true }
      ).pipe(
        tap(() => offer(changed2, void 0)),
        flatMap((subscription) => promise(() => subscription.closed)),
        scoped,
        andThen(fail$1(new Error("the server closed the listen stream"))),
        tapError(
          (error2) => logWarning("MCP event list change listener stopped", { server, error: describe(error2) })
        ),
        retry(
          reopen.pipe(
            setInputType(),
            while_(({ input }) => !(input instanceof ProtocolError))
          )
        ),
        ignore,
        forkScoped
      );
    }
    return connection;
  }
  const error = squash(exit$1.cause);
  if (error instanceof UnauthorizedError || error instanceof InsufficientScopeError)
    return yield* new NeedsAuthError({ server, message: error.message });
  if (error instanceof UnsupportedProtocolVersionError)
    return yield* new ConnectError({
      server,
      message: `${error.message}; the server supports ${error.supported.join(", ")}. Set "protocol" for this server to one of those or to "legacy".`
    });
  return yield* new ConnectError({ server, message: explain(error), answered: !repeats(error) });
});
const decodeMethodNotFound = decodeUnknownOption(
  fromJsonString(Struct({ error: Struct({ code: Literal(-32601) }) }))
);
function repeats(error) {
  if (error instanceof SdkError && error.code === SdkErrorCode.EraNegotiationFailed && error.cause !== void 0)
    return repeats(error.cause);
  return error instanceof SdkError && error.code === SdkErrorCode.RequestTimeout || // Refused credentials, even without OAuth: any connection with them would be refused the same way.
  error instanceof SdkHttpError && (error.status === 401 || error.status === 403) || // The authorization server could not refresh the token for now; see McpOAuth.
  error instanceof OAuthError && error.code === OAuthErrorCode.TemporarilyUnavailable || isTransient(error) || isPlatformError(error);
}
function negotiation(protocol, startup) {
  if (protocol === "legacy") return void 0;
  if (protocol === "auto") return { mode: "auto", probe: { timeoutMs: Math.min(PROBE_TIMEOUT, startup) } };
  return { mode: { pin: protocol } };
}
function toCallToolResult(result) {
  return {
    isError: result.isError === true,
    structured: result.structuredContent,
    content: result.content.flatMap((part) => {
      if (part.type === "text") return [{ type: "text", text: part.text }];
      if (part.type === "image" || part.type === "audio")
        return [{ type: "media", data: part.data, mimeType: part.mimeType }];
      if (part.type === "resource_link") return [{ type: "text", text: part.uri }];
      if (part.type === "resource") {
        const resource = part.resource;
        if ("text" in resource) return [{ type: "text", text: resource.text }];
        if ("blob" in resource && resource.mimeType !== void 0)
          return [{ type: "media", data: resource.blob, mimeType: resource.mimeType, uri: resource.uri }];
        return [{ type: "text", text: resource.uri }];
      }
      return [];
    })
  };
}
const HEADER_TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const HEADER_TYPES = /* @__PURE__ */ new Set(["string", "integer", "boolean"]);
const UNREACHABLE = /* @__PURE__ */ new Set([
  "items",
  "prefixItems",
  "contains",
  "additionalProperties",
  "unevaluatedProperties",
  "unevaluatedItems",
  "propertyNames",
  "patternProperties",
  "dependentSchemas",
  "oneOf",
  "anyOf",
  "allOf",
  "not",
  "if",
  "then",
  "else",
  "$defs",
  "definitions"
]);
function headerParams(schema) {
  const params = [];
  const seen = /* @__PURE__ */ new Set();
  const visit = (node, path, reachable) => {
    if (Array.isArray(node)) return node.map((child) => visit(child, path, false)).find(Boolean);
    if (!isRecord(node)) return void 0;
    const header = node["x-mcp-header"];
    if (header !== void 0) {
      const at = path.join(".") || "<root>";
      if (!reachable || path.length === 0)
        return `${at}: x-mcp-header is only allowed on a property reached through properties`;
      if (typeof header !== "string" || !HEADER_TOKEN.test(header))
        return `${at}: x-mcp-header is not a valid header name`;
      if (typeof node.type !== "string" || !HEADER_TYPES.has(node.type))
        return `${at}: x-mcp-header needs a string, integer or boolean type`;
      if (seen.has(header.toLowerCase())) return `${at}: x-mcp-header ${header} is declared twice`;
      seen.add(header.toLowerCase());
      params.push({ path, header });
    }
    if (isRecord(node.properties))
      for (const [key, child] of Object.entries(node.properties)) {
        const fault = visit(child, [...path, key], reachable);
        if (fault) return fault;
      }
    for (const [key, child] of Object.entries(node)) {
      if (!UNREACHABLE.has(key)) continue;
      const fault = visit(
        isRecord(child) && /^(patternProperties|dependentSchemas|\$defs|definitions)$/.test(key) ? Object.values(child) : child,
        path,
        false
      );
      if (fault) return fault;
    }
    return void 0;
  };
  return visit(schema, [], true) ?? params;
}
function paramHeaders(params, args) {
  return Object.fromEntries(
    params.flatMap((param) => {
      const value = param.path.reduce((node, key) => isRecord(node) ? node[key] : void 0, args);
      const text = typeof value === "string" ? value : typeof value === "boolean" || typeof value === "number" && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)) ? String(value) : void 0;
      if (text === void 0) return [];
      const plain = text !== "" && text === text.trim() && /^[\t\x20-\x7e]*$/.test(text) && !/^=\?base64\?.*\?=$/.test(text);
      return [[`Mcp-Param-${param.header}`, plain ? text : `=?base64?${Buffer.from(text).toString("base64")}?=`]];
    })
  );
}
function matcher(schema) {
  const codec = codecFor(schema);
  if (!codec) return void 0;
  const decode = decodeUnknownOption(codec, { onExcessProperty: "error" });
  return (value) => isSome(decode(value));
}

export { ConnectError, EventStreamRejectedError, EventStreamTerminatedError, EventType, client as McpClient, NeedsAuthError, SessionExpiredError, SkillMismatchError, connect };
