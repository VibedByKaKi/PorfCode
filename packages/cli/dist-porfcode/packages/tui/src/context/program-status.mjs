import { createHash } from 'node:crypto';
import { createEffect, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const APP = "opencode";
const ROOT = "";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function createProgramStatus(input) {
  const sent = /* @__PURE__ */ new Map();
  const send = (key, status) => {
    if (!input.renderer.setProgramStatus(status)) return;
    if (status.state === "clear") {
      sent.delete(key);
      return;
    }
    sent.set(key, JSON.stringify(status));
  };
  createEffect(() => {
    const reports = programStatusReports(input.sessions());
    Array.from(sent.keys()).filter((key) => key !== ROOT && !reports.has(key)).forEach((key) => send(key, { state: "clear", id: key }));
    reports.forEach((status, key) => {
      if (sent.get(key) !== JSON.stringify(status)) send(key, status);
    });
  });
  onCleanup(() => send(ROOT, { state: "clear" }));
}
function programStatusReports(sessions) {
  return new Map([
    [ROOT, root(sessions)],
    ...sessions.map((session) => {
      const id = recordID(session.id);
      return [id, record(session, id)];
    })
  ]);
}
function root(sessions) {
  const blocked = sessions.filter((session) => session.state === "blocked");
  const working = sessions.filter((session) => session.state === "working");
  if (blocked.length === 1) return record(blocked[0]);
  if (blocked.length > 1)
    return {
      state: "blocked",
      kind: blocked.every((session) => session.kind === blocked[0].kind) ? blocked[0].kind : void 0,
      app: APP,
      message: `${blocked.length} sessions need input`
    };
  if (working.length === 1) return record(working[0]);
  if (working.length > 1) return { state: "working", app: APP, message: `${working.length} sessions working` };
  return { state: "idle", app: APP };
}
function record(session, id) {
  const title = clip(session.title, 192);
  if (session.state === "working") return { state: "working", id, app: APP, title };
  return { state: "blocked", kind: session.kind, id, app: APP, title, message: clip(session.message, 2048) };
}
function recordID(id) {
  if (/^[\w.+-]{1,32}$/.test(id)) return id;
  return `ses_${createHash("sha256").update(id).digest("hex").slice(0, 16)}`;
}
function clip(input, bytes) {
  const text = (input ?? "").replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return;
  const encoded = encoder.encode(text);
  if (encoded.byteLength <= bytes) return text;
  return decoder.decode(encoded.subarray(0, bytes - 3)).replace(/\uFFFD+$/, "") + "…";
}

export { createProgramStatus, programStatusReports };
