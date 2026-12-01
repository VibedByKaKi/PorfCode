import * as McpSocketClient from "./socket-client.mjs";
import { d as deserializeMessage } from '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/src-CeKsbNLO.mjs';
import '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/public-CvV4ZHkX.mjs';
import '../../../../node_modules/.bun/@modelcontextprotocol_client@2.4.0/node_modules/@modelcontextprotocol/client/dist/ajvProvider-BIwGVY6G.mjs';
import { try as try_, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

function make(socket) {
  const pending = [];
  let phase = "ready";
  const finish = () => {
    if (phase === "closed") return;
    phase = "closed";
    pending.length = 0;
    transport.onclose?.();
  };
  const receive = (text) => {
    const parsed = try_({
      try: () => deserializeMessage(text),
      catch: (cause) => new Error("Invalid MCP socket frame", { cause })
    });
    if (isFailure(parsed)) return transport.onerror?.(parsed.failure);
    transport.onmessage?.(parsed.success);
  };
  const transport = {
    start: () => {
      if (phase === "closed") return Promise.reject(new Error("Not connected"));
      if (phase === "open") return Promise.reject(new Error("Socket transport already started"));
      phase = "open";
      while (phase === "open" && pending.length > 0) receive(pending.shift());
      return Promise.resolve();
    },
    send: (message) => phase !== "open" ? Promise.reject(new Error("Not connected")) : Promise.try(() => {
      socket.send(JSON.stringify(message));
    }),
    close: () => {
      if (phase === "closed") return Promise.resolve();
      const closed = try_(() => socket.close(1e3));
      finish();
      return isFailure(closed) ? Promise.reject(closed.failure) : Promise.resolve();
    },
    deliver: (text) => {
      if (phase === "closed") return;
      if (phase === "ready" || pending.length > 0) {
        pending.push(text);
        return;
      }
      receive(text);
    },
    ended: finish
  };
  return transport;
}

export { socketClient as McpSocketClient, make };
