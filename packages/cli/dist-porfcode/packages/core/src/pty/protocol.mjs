import * as PtyProtocol from "./protocol.mjs";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const REPLAY_CHUNK = 64 * 1024;
function metaFrame(cursor) {
  const bytes = encoder.encode(JSON.stringify({ cursor }));
  const out = new Uint8Array(bytes.length + 1);
  out[0] = 0;
  out.set(bytes, 1);
  return out;
}
function chunks(data) {
  const out = [];
  for (let i = 0; i < data.length; i += REPLAY_CHUNK) out.push(data.slice(i, i + REPLAY_CHUNK));
  return out;
}
function decodeInput(message) {
  if (typeof message === "string") return message;
  try {
    return decoder.decode(message instanceof ArrayBuffer ? new Uint8Array(message) : message);
  } catch {
    return void 0;
  }
}

export { REPLAY_CHUNK, chunks, decodeInput, metaFrame };
