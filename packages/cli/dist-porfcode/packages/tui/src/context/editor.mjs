import { onMount, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { isRecord } from '../util/record.mjs';
import { useTuiPaths } from './runtime.mjs';
import { createSimpleContext } from './helper.mjs';
import { editorIntegration } from '../editor.mjs';
import { none, getOrUndefined, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Union, Struct, String, optional, Literals, decodeTo, Number as Number$1, mutable, Array as ArraySchema, isMinLength, Unknown, Null } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const MCP_PROTOCOL_VERSION = "2025-11-25";
const JsonRpcMessageSchema = Struct({
  id: optional(Union([Number$1, String, Null])),
  method: optional(String),
  params: optional(Unknown),
  result: optional(Unknown),
  error: optional(
    Struct({
      code: optional(Number$1),
      message: optional(String)
    })
  )
});
const PositionSchema = Struct({
  line: Number$1,
  character: Number$1
});
const EditorSelectionRangeSchema = Struct({
  text: String,
  selection: Struct({
    start: PositionSchema,
    end: PositionSchema
  })
});
const EditorSelectionRangesSchema = Struct({
  filePath: String,
  source: optional(Literals(["websocket", "zed"])),
  ranges: mutable(ArraySchema(EditorSelectionRangeSchema).check(isMinLength(1)))
});
const EditorSelectionSchema = Union([
  EditorSelectionRangesSchema,
  Struct({
    text: String,
    filePath: String,
    source: optional(Literals(["websocket", "zed"])),
    selection: Struct({
      start: PositionSchema,
      end: PositionSchema
    })
  })
]).pipe(
  decodeTo(EditorSelectionRangesSchema, {
    decode: transform(
      (value) => "ranges" in value ? value : {
        filePath: value.filePath,
        source: value.source,
        ranges: [
          {
            text: value.text,
            selection: value.selection
          }
        ]
      }
    ),
    encode: passthrough()
  })
);
const EditorMentionSchema = Struct({
  filePath: String,
  lineStart: Number$1,
  lineEnd: Number$1
});
const EditorServerInfoSchema = Struct({
  protocolVersion: optional(String),
  serverInfo: optional(
    Struct({
      name: optional(String),
      version: optional(String)
    })
  )
});
const decodeJsonRpcMessage = decodeUnknownOption(JsonRpcMessageSchema);
const decodeEditorSelection = decodeUnknownOption(EditorSelectionSchema);
const decodeEditorMention = decodeUnknownOption(EditorMentionSchema);
const decodeEditorServerInfo = decodeUnknownOption(EditorServerInfoSchema);
const { use: useEditorContext, provider: EditorContextProvider } = createSimpleContext({
  name: "EditorContext",
  init: (props) => {
    const paths = useTuiPaths();
    const editor = props.integration ?? editorIntegration;
    const value = process.env.CLAUDE_CODE_SSE_PORT || process.env.OPENCODE_EDITOR_SSE_PORT;
    const parsedPort = value ? Number.parseInt(value, 10) : void 0;
    const port = parsedPort && Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : void 0;
    const zedTerminal = process.env.ZED_TERM === "true" || process.env.TERM_PROGRAM?.toLowerCase() === "zed";
    const mentionListeners = /* @__PURE__ */ new Set();
    const WebSocketImpl = props.WebSocketImpl ?? WebSocket;
    const [store, setStore] = createStore({
      status: "disabled",
      selection: void 0,
      selectionSent: false,
      server: void 0
    });
    let socket;
    let closed = false;
    let reconnect;
    let attempt = 0;
    let requestID = 0;
    let zedSelection;
    let lastZedSelectionKey;
    let directory = paths.cwd;
    let preserveSelectionOnReconnect = false;
    const pending = /* @__PURE__ */ new Map();
    const setSelection = (selection) => {
      const changed = editorSelectionKey(selection) !== editorSelectionKey(store.selection);
      setStore("selection", selection);
      if (changed) setStore("selectionSent", false);
    };
    const clearSelectionForReconnect = (options) => {
      if (preserveSelectionOnReconnect) {
        preserveSelectionOnReconnect = false;
        return;
      }
      if (options?.resetZedSelectionKey) lastZedSelectionKey = void 0;
      setSelection(void 0);
    };
    const send = (payload) => {
      if (!socket || socket.readyState !== 1) return;
      socket.send(JSON.stringify({ jsonrpc: "2.0", ...payload }));
    };
    const request = (method, params) => {
      requestID += 1;
      pending.set(requestID, method);
      send({ id: requestID, method, params });
    };
    const connect = () => {
      if (closed) return;
      const connection = resolveEditorConnection(directory, port, editor.connection);
      if (!connection) {
        if (!zedTerminal) {
          setStore("status", "disabled");
          scheduleReconnect();
          return;
        }
        if (!editor.selection) {
          setStore("status", "disabled");
          scheduleReconnect();
          return;
        }
        zedSelection ??= editor.selection(directory).then((result) => {
          if (closed || socket) return;
          if (!isRecord(result) || result.type === "unavailable") return;
          const decoded = result.type === "selection" ? decodeEditorSelection(result.selection) : none();
          const selection = getOrUndefined(decoded);
          const key = editorSelectionKey(selection);
          if (key !== lastZedSelectionKey) {
            lastZedSelectionKey = key;
            setSelection(selection);
            setStore("status", selection ? "connected" : "disabled");
          }
        }).catch(() => {
        }).finally(() => {
          zedSelection = void 0;
        });
        scheduleZedPoll();
        return;
      }
      setStore("status", "connecting");
      const current = openEditorSocket(connection, WebSocketImpl);
      socket = current;
      current.addEventListener("open", () => {
        if (socket !== current) {
          current.close();
          return;
        }
        attempt = 0;
        setStore("status", "connected");
        request("initialize", {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: "opencode", version: "0.0.0" }
        });
      });
      current.addEventListener("message", (event) => {
        const message = parseMessage(event.data);
        if (!message) return;
        const selection = message.method === "selection_changed" ? decodeEditorSelection(message.params) : none();
        if (isSome(selection)) {
          setSelection({ ...selection.value, source: "websocket" });
          return;
        }
        const mention = message.method === "at_mentioned" ? decodeEditorMention(message.params) : none();
        if (isSome(mention)) {
          mentionListeners.forEach((listener) => listener(mention.value));
          return;
        }
        if (typeof message.id !== "number") return;
        const method = pending.get(message.id);
        if (!method) return;
        pending.delete(message.id);
        if (message.error) return;
        const initialize = method === "initialize" ? decodeEditorServerInfo(message.result) : none();
        if (isSome(initialize)) {
          setStore("server", initialize.value);
          send({ method: "notifications/initialized" });
          return;
        }
      });
      current.addEventListener("close", () => {
        if (socket !== current) return;
        socket = void 0;
        pending.clear();
        if (closed) return;
        setStore("status", "connecting");
        scheduleReconnect();
      });
    };
    const scheduleReconnect = () => {
      if (closed) return;
      if (reconnect) clearTimeout(reconnect);
      attempt += 1;
      const delay = Math.min(1e3 * 2 ** (attempt - 1), 1e4);
      reconnect = setTimeout(connect, delay);
    };
    const scheduleZedPoll = () => {
      if (closed) return;
      if (reconnect) clearTimeout(reconnect);
      reconnect = setTimeout(connect, 1e3);
    };
    const reconnectWithDirectory = (nextDirectory) => {
      const resolved = nextDirectory || paths.cwd;
      const sameDirectory = directory === resolved;
      clearSelectionForReconnect({ resetZedSelectionKey: !sameDirectory });
      if (sameDirectory) return;
      directory = resolved;
      attempt = 0;
      pending.clear();
      if (reconnect) clearTimeout(reconnect);
      reconnect = void 0;
      if (socket) {
        const current = socket;
        socket = void 0;
        current.close();
      }
      setStore("status", "disabled");
      setStore("server", void 0);
      connect();
    };
    onMount(() => {
      connect();
      onCleanup(() => {
        closed = true;
        if (reconnect) clearTimeout(reconnect);
        socket?.close();
      });
    });
    return {
      enabled() {
        return Boolean(resolveEditorConnection(directory, port, editor.connection) || zedTerminal && editor.selection);
      },
      connected() {
        return store.status === "connected";
      },
      selection() {
        return store.selection;
      },
      clearSelection() {
        lastZedSelectionKey = void 0;
        zedSelection = void 0;
        setSelection(void 0);
      },
      preserveSelectionFromNewSession() {
        preserveSelectionOnReconnect = true;
      },
      markSelectionSent() {
        if (!store.selection) return;
        setStore("selectionSent", true);
      },
      labelState() {
        if (!store.selection) return "none";
        return store.selectionSent ? "sent" : "pending";
      },
      onMention(listener) {
        mentionListeners.add(listener);
        return () => mentionListeners.delete(listener);
      },
      server() {
        return store.server;
      },
      reconnect(directory2) {
        reconnectWithDirectory(directory2);
      }
    };
  }
});
function resolveEditorConnection(directory, port, discover) {
  if (port) {
    return {
      url: `ws://127.0.0.1:${port}`,
      source: `env:${port}`
    };
  }
  return discover?.(directory);
}
function editorSelectionKey(selection) {
  if (!selection) return "";
  return [
    selection.filePath,
    ...selection.ranges.flatMap((range) => [
      range.selection.start.line,
      range.selection.start.character,
      range.selection.end.line,
      range.selection.end.character,
      range.text
    ])
  ].join("\0");
}
function openEditorSocket(connection, WebSocketImpl) {
  if (!connection.authToken) return new WebSocketImpl(connection.url);
  return new WebSocketImpl(connection.url, {
    headers: {
      "x-claude-code-ide-authorization": connection.authToken
    }
  });
}
function parseMessage(value) {
  if (typeof value !== "string") return;
  try {
    return getOrUndefined(decodeJsonRpcMessage(JSON.parse(value)));
  } catch {
    return;
  }
}

export { EditorContextProvider, editorSelectionKey, useEditorContext };
