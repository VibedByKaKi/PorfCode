import { Info } from '../../../schema/src/persistent-pty.mjs';
import { Union, Struct, optional, Literals, Number, Literal, String as String$1, NullOr, decodeUnknownOption, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const PersistentPtyMessage = Union([
  Struct({
    type: Literal("attached"),
    inputProtocol: optional(Number),
    info: Struct({ size: Info.fields.size }),
    role: optional(Literals(["controller", "observer"]))
  }),
  Struct({ type: Literal("replay_complete") }),
  Struct({
    type: Literal("resized"),
    cols: Number,
    rows: Number,
    checkpoint: String$1
  }),
  Struct({
    type: Literal("controller_changed"),
    attachmentID: optional(NullOr(String$1))
  }),
  Struct({
    type: Literal("exited"),
    exitCode: optional(NullOr(Number))
  }),
  Struct({ type: Literal("title_changed"), title: String$1 }),
  Struct({ type: Literal("foreground_process_changed"), process: NullOr(String$1) })
]);
const decodeMessage = decodeUnknownOption(fromJsonString(PersistentPtyMessage));
function decodePersistentPtyMessage(text) {
  return decodeMessage(text);
}
function persistentPtyFrame(size, data) {
  const frame = new Uint8Array(5 + (data?.byteLength ?? 0));
  const view = new DataView(frame.buffer);
  frame[0] = data ? 1 : 0;
  view.setUint16(1, size.cols);
  view.setUint16(3, size.rows);
  if (data) frame.set(data, 5);
  return frame;
}
function createPersistentPtyClient(api, options) {
  return {
    async connect(input) {
      const token = await api.experimental.persistentPty.connectToken({
        ptyID: input.ptyID,
        "x-opencode-ticket": "1"
      });
      const baseUrl = new URL(options.url);
      if (!baseUrl.pathname.endsWith("/")) baseUrl.pathname += "/";
      const url = new URL(`api/experimental/persistent-pty/${encodeURIComponent(input.ptyID)}/connect`, baseUrl);
      url.searchParams.set("ticket", token.ticket);
      url.searchParams.set("cursor", String(input.cursor));
      url.searchParams.set("attachment_id", input.attachmentID);
      url.searchParams.set("takeover", String(input.takeover ?? false));
      url.searchParams.set("input_protocol", "1");
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const socket = options.openSocket?.(url) ?? new WebSocket(url);
      socket.binaryType = "arraybuffer";
      return socket;
    }
  };
}

export { PersistentPtyMessage, createPersistentPtyClient, decodePersistentPtyMessage, persistentPtyFrame };
