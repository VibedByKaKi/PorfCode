import * as BrowserTunnelMachine from "./tunnel-machine.mjs";
const MAX_TUNNELS = 64;
const initial = () => ({ status: "active", entries: /* @__PURE__ */ new Map() });
const DISPOSED = { status: "disposed" };
function transition(state, event) {
  if (state.status === "disposed") {
    if (event.type === "open.connected" || event.type === "open.failed") return destroy(state, event.id);
    return unchanged(state);
  }
  if (event.type === "disposed")
    return { state: DISPOSED, effects: Array.from(state.entries.keys(), (id) => ({ type: "destroy-socket", id })) };
  const entry = state.entries.get(event.id);
  switch (event.type) {
    case "open.started":
      if (entry || state.entries.size >= MAX_TUNNELS) return unchanged(state);
      return { state: put(state, event.id, { status: "connecting" }), effects: [] };
    case "open.connected":
      if (!entry) return destroy(state, event.id);
      if (entry.status !== "connecting") return unchanged(state);
      return {
        state: put(state, event.id, {
          status: "open",
          reading: false,
          writing: false,
          readEnded: false,
          writeEnded: false,
          error: void 0
        }),
        effects: []
      };
    case "open.failed":
    case "tunnel.closed":
      return entry ? evict(state, event.id) : unchanged(state);
  }
  if (entry?.status !== "open") return unchanged(state);
  switch (event.type) {
    case "socket.errored":
      if (entry.error) return unchanged(state);
      return { state: put(state, event.id, { ...entry, error: event.error }), effects: [] };
    case "socket.closed":
      if (entry.reading || entry.writing || !entry.readEnded) return unchanged(state);
      return evict(state, event.id);
    case "read.started":
      if (entry.reading) return unchanged(state);
      return { state: put(state, event.id, { ...entry, reading: true }), effects: [] };
    case "read.settled": {
      if (!entry.reading) return unchanged(state);
      const readEnded = entry.readEnded || event.outcome === "eof";
      if (event.outcome === "error" || readEnded && (entry.writeEnded || event.socketClosed))
        return evict(state, event.id);
      return { state: put(state, event.id, { ...entry, reading: false, readEnded }), effects: [] };
    }
    case "write.started":
      if (entry.writing || entry.writeEnded || entry.error) return unchanged(state);
      return { state: put(state, event.id, { ...entry, writing: true }), effects: [] };
    case "write.settled": {
      if (!entry.writing) return unchanged(state);
      const writeEnded = entry.writeEnded || event.outcome === "ok" && event.end;
      if (event.outcome === "interrupted" || entry.readEnded && (writeEnded || event.socketClosed))
        return evict(state, event.id);
      return { state: put(state, event.id, { ...entry, writing: false, writeEnded }), effects: [] };
    }
  }
}
function openError(state) {
  if (state.status === "disposed") return new Error("Browser attachment is closed.");
  if (state.entries.size >= MAX_TUNNELS)
    return new Error(`Browser attachment has reached its ${MAX_TUNNELS}-connection limit.`);
}
function isOpen(state, id) {
  return state.status === "active" && state.entries.get(id)?.status === "open";
}
function readError(state, id) {
  const entry = state.status === "active" ? state.entries.get(id) : void 0;
  if (entry?.status !== "open") return new Error("Browser tunnel is closed or unknown.");
  if (entry.reading) return new Error("Only one read may be pending per browser tunnel.");
}
function writeError(state, id) {
  const entry = state.status === "active" ? state.entries.get(id) : void 0;
  if (entry?.status !== "open" || entry.writeEnded) return new Error("Browser tunnel is not writable.");
  if (entry.error) return entry.error;
  if (entry.writing) return new Error("Only one write may be pending per browser tunnel.");
}
function socketError(state, id) {
  const entry = state.status === "active" ? state.entries.get(id) : void 0;
  return entry?.status === "open" ? entry.error : void 0;
}
function put(state, id, entry) {
  return { status: "active", entries: new Map(state.entries).set(id, entry) };
}
function evict(state, id) {
  const entries = new Map(state.entries);
  entries.delete(id);
  return { state: { status: "active", entries }, effects: [{ type: "destroy-socket", id }] };
}
function destroy(state, id) {
  return { state, effects: [{ type: "destroy-socket", id }] };
}
function unchanged(state) {
  return { state, effects: [] };
}

export { MAX_TUNNELS, initial, isOpen, openError, readError, socketError, transition, writeError };
