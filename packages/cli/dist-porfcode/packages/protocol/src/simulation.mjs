import { Union, String as String$1, Number, Null, decodeUnknownSync, Json, optional, Literal, Struct, optionalKey, Never, TaggedError, NonEmptyString, Literals, Array as ArraySchema, isUnique, Int, isGreaterThan, isMinLength, Boolean, isInt, isGreaterThanOrEqualTo, makeFilter, decodeUnknownEffect, fromJsonString, Record, withDecodingDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/rpc/RpcGroup.mjs';
import { gen, fail, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/rpc/Rpc.mjs';

const JsonRpcID = Union([String$1, Number, Null]);
const decodeJson = decodeUnknownSync(Json);
var JsonRpc;
((JsonRpc2) => {
  JsonRpc2.RequestFields = {
    jsonrpc: Literal("2.0"),
    id: optional(JsonRpcID)
  };
  JsonRpc2.Request = Struct({
    ...JsonRpc2.RequestFields,
    method: String$1,
    params: optional(Json)
  });
  JsonRpc2.ErrorObject = Struct({
    code: Number,
    message: String$1,
    data: optional(Json)
  });
  JsonRpc2.Response = Union(
    [
      Struct({
        jsonrpc: Literal("2.0"),
        id: JsonRpcID,
        result: Json,
        error: optionalKey(Never)
      }),
      Struct({
        jsonrpc: Literal("2.0"),
        id: JsonRpcID,
        result: optionalKey(Never),
        error: JsonRpc2.ErrorObject
      })
    ],
    { mode: "oneOf" }
  );
  JsonRpc2.decodeRequest = decodeUnknownSync(JsonRpc2.Request);
  function success(id, result) {
    if (id === void 0) return void 0;
    return { jsonrpc: "2.0", id, result: decodeJson(result) };
  }
  JsonRpc2.success = success;
  function failure(id, error) {
    return {
      jsonrpc: "2.0",
      id: id ?? null,
      error: {
        code: -32e3,
        message: error instanceof Error ? error.message : String(error)
      }
    };
  }
  JsonRpc2.failure = failure;
})(JsonRpc || (JsonRpc = {}));
class SimulationRequestError extends TaggedError()("SimulationRequestError", {
  method: String$1,
  code: Number,
  message: String$1,
  data: optionalKey(Json)
}) {
}
const request = (tag, options) => make$1(tag, { ...options, error: SimulationRequestError });
var Handshake;
((Handshake2) => {
  Handshake2.ProtocolVersion = Literal(1);
  Handshake2.Capability = NonEmptyString;
  Handshake2.EndpointRole = Literals(["ui", "backend"]);
  Handshake2.Surface = NonEmptyString;
  Handshake2.DefaultSurface = "terminal";
  Handshake2.surfaceOf = (response) => response.surface ?? Handshake2.DefaultSurface;
  Handshake2.Identity = Struct({
    name: NonEmptyString,
    version: NonEmptyString
  });
  Handshake2.Params = Struct({
    client: Handshake2.Identity,
    expectedRole: Handshake2.EndpointRole,
    offeredVersions: ArraySchema(Int.check(isGreaterThan(0))).check(
      isMinLength(1),
      isUnique()
    ),
    requiredCapabilities: ArraySchema(Handshake2.Capability).check(isUnique()),
    optionalCapabilities: ArraySchema(Handshake2.Capability).check(isUnique())
  });
  Handshake2.Response = Struct({
    protocolVersion: Handshake2.ProtocolVersion,
    role: Handshake2.EndpointRole,
    server: Handshake2.Identity,
    capabilities: ArraySchema(Handshake2.Capability).check(isUnique()),
    surface: optionalKey(Handshake2.Surface)
  });
  Handshake2.Request = Struct({
    ...JsonRpc.RequestFields,
    method: Literal("simulation.handshake"),
    params: Handshake2.Params
  });
  class RoleMismatchError extends TaggedError()(
    "SimulationHandshake.RoleMismatchError",
    {
      expected: Handshake2.EndpointRole,
      actual: Handshake2.EndpointRole,
      message: String$1
    }
  ) {
  }
  Handshake2.RoleMismatchError = RoleMismatchError;
  class UnsupportedProtocolError extends TaggedError()(
    "SimulationHandshake.UnsupportedProtocolError",
    {
      offered: ArraySchema(Number),
      supported: ArraySchema(Handshake2.ProtocolVersion),
      message: String$1
    }
  ) {
  }
  Handshake2.UnsupportedProtocolError = UnsupportedProtocolError;
  class MissingCapabilityError extends TaggedError()(
    "SimulationHandshake.MissingCapabilityError",
    {
      missing: ArraySchema(Handshake2.Capability),
      message: String$1
    }
  ) {
  }
  Handshake2.MissingCapabilityError = MissingCapabilityError;
  function dispatch(action, params) {
    return gen(function* () {
      if (params.expectedRole !== action.role) {
        return yield* fail(
          new RoleMismatchError({
            expected: params.expectedRole,
            actual: action.role,
            message: `Expected simulation endpoint role ${params.expectedRole}, received ${action.role}`
          })
        );
      }
      if (!params.offeredVersions.includes(1)) {
        return yield* fail(
          new UnsupportedProtocolError({
            offered: params.offeredVersions,
            supported: [1],
            message: "No mutually supported simulation protocol version"
          })
        );
      }
      const installed = new Set(action.capabilities);
      const missing = params.requiredCapabilities.filter((capability) => !installed.has(capability));
      if (missing.length > 0) {
        return yield* fail(
          new MissingCapabilityError({
            missing,
            message: `Simulation endpoint is missing required capabilities: ${missing.join(", ")}`
          })
        );
      }
      return {
        protocolVersion: 1,
        role: action.role,
        server: action.server,
        capabilities: Array.from(installed),
        ...action.surface === void 0 ? {} : { surface: action.surface }
      };
    });
  }
  Handshake2.dispatch = dispatch;
})(Handshake || (Handshake = {}));
var Frontend;
((Frontend2) => {
  Frontend2.Capabilities = [
    "ui.type",
    "ui.press",
    "ui.enter",
    "ui.arrow",
    "ui.focus",
    "ui.click",
    "ui.click.semantic",
    "ui.mouse",
    "ui.resize",
    "ui.matches",
    "ui.state",
    "ui.snapshot"
  ];
  Frontend2.KeyModifiers = Struct({
    ctrl: optional(Boolean),
    shift: optional(Boolean),
    meta: optional(Boolean),
    super: optional(Boolean),
    hyper: optional(Boolean)
  });
  Frontend2.SemanticClickTarget = Struct({
    id: NonEmptyString,
    instance: optionalKey(NonEmptyString),
    element: Number.check(isInt(), isGreaterThan(0))
  });
  const MousePosition = {
    x: Int.check(isGreaterThanOrEqualTo(0)),
    y: Int.check(isGreaterThanOrEqualTo(0)),
    modifiers: optionalKey(
      Struct({
        shift: optionalKey(Boolean),
        alt: optionalKey(Boolean),
        ctrl: optionalKey(Boolean)
      })
    )
  };
  Frontend2.MouseParams = Union([
    Struct({ ...MousePosition, action: Literal("move") }),
    Struct({
      ...MousePosition,
      action: Literals(["down", "up"]),
      button: optionalKey(Literals(["left", "middle", "right"]))
    }),
    Struct({
      ...MousePosition,
      action: Literal("scroll"),
      direction: Literals(["up", "down", "left", "right"])
    })
  ]);
  Frontend2.Action = Union([
    Struct({ type: Literal("ui.type"), text: String$1 }),
    Struct({ type: Literal("ui.press"), key: String$1, modifiers: optional(Frontend2.KeyModifiers) }),
    Struct({ type: Literal("ui.enter") }),
    Struct({ type: Literal("ui.arrow"), direction: Literals(["up", "down", "left", "right"]) }),
    Struct({ type: Literal("ui.focus"), target: Number }),
    Struct({ type: Literal("ui.mouse"), params: Frontend2.MouseParams }),
    Struct({
      type: Literal("ui.click"),
      target: Number,
      x: Number,
      y: Number,
      semantic: optionalKey(Frontend2.SemanticClickTarget)
    }),
    Struct({ type: Literal("ui.resize"), cols: Number, rows: Number })
  ]);
  Frontend2.Element = Struct({
    id: String$1,
    num: Number,
    x: Number,
    y: Number,
    width: Number,
    height: Number,
    focusable: Boolean,
    focused: Boolean,
    clickable: Boolean,
    editor: Boolean
  });
  Frontend2.State = Struct({
    focused: Struct({
      renderable: optional(Number),
      editor: Boolean
    }),
    elements: ArraySchema(Frontend2.Element)
  });
  Frontend2.SemanticNode = Struct({
    id: NonEmptyString,
    instance: optionalKey(NonEmptyString),
    parent: optionalKey(NonEmptyString),
    role: NonEmptyString,
    label: optionalKey(NonEmptyString),
    element: Number.check(isInt(), isGreaterThan(0)),
    focused: optionalKey(Boolean),
    selected: optionalKey(Boolean),
    expanded: optionalKey(Boolean),
    disabled: optionalKey(Boolean)
  });
  Frontend2.SemanticSnapshot = Struct({
    format: Literal("opencode-ui-snapshot-v1"),
    nodes: ArraySchema(Frontend2.SemanticNode).check(
      makeFilter((nodes) => {
        const ids = new Set(nodes.map((node) => node.id));
        if (ids.size !== nodes.length) return "semantic node ids must be unique";
        if (new Set(nodes.map((node) => node.element)).size !== nodes.length)
          return "semantic node elements must be unique";
        if (nodes.some((node) => node.parent !== void 0 && !ids.has(node.parent)))
          return "semantic node parents must reference another node";
        const parents = new Map(nodes.map((node) => [node.id, node.parent]));
        for (const node of nodes) {
          const visited = /* @__PURE__ */ new Set();
          let current = node.id;
          while (current !== void 0) {
            if (visited.has(current)) return "semantic node hierarchy must be acyclic";
            visited.add(current);
            current = parents.get(current);
          }
        }
        return void 0;
      })
    )
  });
  Frontend2.Matches = Boolean;
  Frontend2.TypeParams = Struct({ text: String$1 });
  Frontend2.MatchesParams = Struct({ text: String$1 });
  Frontend2.PressParams = Struct({ key: String$1, modifiers: optional(Frontend2.KeyModifiers) });
  Frontend2.pressParams = (key, modifiers) => ({
    key,
    ...modifiers === void 0 ? {} : { modifiers }
  });
  Frontend2.ArrowParams = Struct({ direction: Literals(["up", "down", "left", "right"]) });
  Frontend2.FocusParams = Struct({ target: Number });
  Frontend2.ClickParams = Struct({
    target: Number,
    x: Number,
    y: Number,
    semantic: optionalKey(Frontend2.SemanticClickTarget)
  });
  Frontend2.ResizeParams = Struct({ cols: Number, rows: Number });
  Frontend2.Request = Union([
    Handshake.Request,
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.type"), params: Frontend2.TypeParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.press"), params: Frontend2.PressParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.arrow"), params: Frontend2.ArrowParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.focus"), params: Frontend2.FocusParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.click"), params: Frontend2.ClickParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.mouse"), params: Frontend2.MouseParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.resize"), params: Frontend2.ResizeParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("ui.matches"), params: Frontend2.MatchesParams }),
    Struct({
      ...JsonRpc.RequestFields,
      method: Literals(["ui.enter", "ui.state", "ui.snapshot"])
    })
  ]);
  Frontend2.decodeRequest = decodeUnknownSync(Frontend2.Request);
  Frontend2.decodeRequestEffect = decodeUnknownEffect(fromJsonString(Frontend2.Request));
})(Frontend || (Frontend = {}));
var Backend;
((Backend2) => {
  Backend2.Capabilities = [
    "llm.attach",
    "llm.chunk",
    "llm.finish",
    "llm.disconnect",
    "llm.pending",
    "llm.request",
    "llm.tool-input-delta",
    "tool.attach",
    "tool.update",
    "tool.finish",
    "tool.fail",
    "tool.invocation",
    "tool.cancel"
  ];
  Backend2.Item = Union([
    Struct({ type: Literal("textDelta"), text: String$1 }),
    Struct({ type: Literal("reasoningDelta"), text: String$1 }),
    Struct({
      type: Literal("toolInputStart"),
      index: Number,
      id: String$1,
      name: String$1
    }),
    Struct({
      type: Literal("toolInputDelta"),
      index: Number,
      text: String$1
    }),
    Struct({
      type: Literal("toolCall"),
      index: Number,
      id: String$1,
      name: String$1,
      input: Json
    }),
    Struct({ type: Literal("raw"), chunk: Json })
  ]);
  Backend2.FinishReason = Literals(["stop", "tool-calls", "length", "content-filter"]);
  Backend2.ToolContent = Union([
    Struct({ type: Literal("text"), text: String$1 }),
    Struct({
      type: Literal("file"),
      data: String$1,
      mime: NonEmptyString,
      name: optionalKey(String$1)
    })
  ]);
  const ProviderSafeName = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
  const ToolName = NonEmptyString.check(
    makeFilter(
      (name) => ProviderSafeName.test(name) ? void 0 : "simulated tool names must be provider-safe"
    )
  );
  const ToolNamespace = NonEmptyString.check(
    makeFilter(
      (namespace) => namespace.split(".").every((segment) => ProviderSafeName.test(segment)) ? void 0 : "simulated tool namespaces must contain provider-safe segments"
    )
  );
  Backend2.ToolRegistration = Struct({
    name: ToolName,
    description: String$1,
    inputSchema: Record(String$1, Json),
    outputSchema: optionalKey(Record(String$1, Json)),
    permission: optionalKey(NonEmptyString),
    options: optionalKey(
      Struct({
        namespace: optionalKey(ToolNamespace),
        codemode: optionalKey(Boolean)
      })
    )
  });
  Backend2.ToolAttachParams = Struct({
    tools: ArraySchema(Backend2.ToolRegistration).check(
      makeFilter((tools) => {
        const names = tools.map(exposedToolName);
        if (names.some((name) => !ProviderSafeName.test(name)))
          return "simulated tool names including namespaces must be provider-safe";
        if (new Set(names).size !== names.length) return "simulated tool registrations must have unique exposed names";
        if (tools.some(
          (tool) => tool.name === "execute" && tool.options?.namespace === void 0 && tool.options?.codemode === false
        ))
          return 'direct simulated tool name "execute" is reserved';
        return void 0;
      })
    )
  });
  function exposedToolName(registration) {
    return registration.options?.namespace === void 0 ? registration.name : `${registration.options.namespace.replaceAll(".", "_")}_${registration.name}`;
  }
  Backend2.exposedToolName = exposedToolName;
  Backend2.ToolProgress = Record(String$1, Json);
  Backend2.ToolOutput = Struct({
    structured: Json,
    content: ArraySchema(Backend2.ToolContent)
  });
  Backend2.ToolUpdateParams = Struct({
    id: String$1,
    sequence: Int.check(isGreaterThanOrEqualTo(0)),
    update: Backend2.ToolProgress
  });
  Backend2.ToolFinishParams = Struct({ id: String$1, output: Backend2.ToolOutput });
  Backend2.ToolFailParams = Struct({ id: String$1, message: String$1 });
  Backend2.ToolInvocation = Struct({
    id: String$1,
    name: String$1,
    input: Json,
    context: Struct({
      sessionID: String$1,
      agent: String$1,
      messageID: String$1,
      id: String$1
    })
  });
  Backend2.ToolCancellation = Struct({
    id: String$1,
    reason: Literal("interrupted")
  });
  Backend2.Attached = Struct({ attached: Literal(true) });
  Backend2.Ok = Struct({ ok: Literal(true) });
  Backend2.ChunkParams = Struct({ id: String$1, items: ArraySchema(Backend2.Item) });
  Backend2.FinishParams = Struct({
    id: String$1,
    reason: Backend2.FinishReason.pipe(withDecodingDefault(succeed("stop")))
  });
  Backend2.FinishPayload = Struct({
    id: String$1,
    reason: optionalKey(Backend2.FinishReason)
  });
  Backend2.DisconnectParams = Struct({ id: String$1 });
  Backend2.Request = Union([
    Handshake.Request,
    Struct({ ...JsonRpc.RequestFields, method: Literal("llm.chunk"), params: Backend2.ChunkParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("llm.finish"), params: Backend2.FinishParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("llm.disconnect"), params: Backend2.DisconnectParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("tool.attach"), params: Backend2.ToolAttachParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("tool.update"), params: Backend2.ToolUpdateParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("tool.finish"), params: Backend2.ToolFinishParams }),
    Struct({ ...JsonRpc.RequestFields, method: Literal("tool.fail"), params: Backend2.ToolFailParams }),
    Struct({
      ...JsonRpc.RequestFields,
      method: Literals(["llm.attach", "llm.pending"])
    })
  ]);
  Backend2.decodeRequest = decodeUnknownSync(Backend2.Request);
  Backend2.decodeRequestEffect = decodeUnknownEffect(fromJsonString(Backend2.Request));
  Backend2.ProviderInvocation = Struct({ id: String$1, url: String$1, body: Json });
  Backend2.Pending = Struct({ invocations: ArraySchema(Backend2.ProviderInvocation) });
  Backend2.NetworkLogEntry = Struct({
    time: Number,
    method: String$1,
    url: String$1,
    matched: Boolean
  });
  Backend2.Notification = Union([
    Struct({
      jsonrpc: Literal("2.0"),
      method: Literal("llm.request"),
      params: Backend2.ProviderInvocation
    }),
    Struct({
      jsonrpc: Literal("2.0"),
      method: Literal("tool.invocation"),
      params: Backend2.ToolInvocation
    }),
    Struct({
      jsonrpc: Literal("2.0"),
      method: Literal("tool.cancel"),
      params: Backend2.ToolCancellation
    })
  ]);
  Backend2.decodeNotification = decodeUnknownSync(Backend2.Notification);
  Backend2.decodeNotificationEffect = decodeUnknownEffect(fromJsonString(Backend2.Notification));
})(Backend || (Backend = {}));
make(
  request("simulation.handshake", { payload: Handshake.Params, success: Handshake.Response }),
  request("ui.state", { success: Frontend.State }),
  request("ui.snapshot", { success: Frontend.SemanticSnapshot }),
  request("ui.matches", { payload: Frontend.MatchesParams, success: Frontend.Matches }),
  request("ui.type", { payload: Frontend.TypeParams, success: Frontend.State }),
  request("ui.press", { payload: Frontend.PressParams, success: Frontend.State }),
  request("ui.enter", { success: Frontend.State }),
  request("ui.arrow", { payload: Frontend.ArrowParams, success: Frontend.State }),
  request("ui.focus", { payload: Frontend.FocusParams, success: Frontend.State }),
  request("ui.click", { payload: Frontend.ClickParams, success: Frontend.State }),
  request("ui.mouse", { payload: Frontend.MouseParams, success: Frontend.State }),
  request("ui.resize", { payload: Frontend.ResizeParams, success: Frontend.State })
);
make(
  request("simulation.handshake", { payload: Handshake.Params, success: Handshake.Response }),
  request("llm.attach", { success: Backend.Attached }),
  request("llm.pending", { success: Backend.Pending }),
  request("llm.chunk", { payload: Backend.ChunkParams, success: Backend.Ok }),
  request("llm.finish", { payload: Backend.FinishPayload, success: Backend.Ok }),
  request("llm.disconnect", { payload: Backend.DisconnectParams, success: Backend.Ok }),
  request("tool.attach", { payload: Backend.ToolAttachParams, success: Backend.Attached }),
  request("tool.update", { payload: Backend.ToolUpdateParams, success: Backend.Ok }),
  request("tool.finish", { payload: Backend.ToolFinishParams, success: Backend.Ok }),
  request("tool.fail", { payload: Backend.ToolFailParams, success: Backend.Ok })
);

export { Backend, Frontend, Handshake, JsonRpc, SimulationRequestError, request };
