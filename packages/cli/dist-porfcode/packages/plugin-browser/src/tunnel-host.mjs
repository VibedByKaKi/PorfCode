import * as BrowserTunnelHost from "./tunnel-host.mjs";
import { Reference as Reference$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const STREAM_CAPABILITY = "tunnel.ws.v1";
const BROWSER_TUNNEL_PATH = "/api/experimental/browser/tunnel";
const CLOSE_ATTACHMENT_CLOSED = 4001;
const CLOSE_ATTACHMENT_REPLACED = 4002;
const Reference = Reference$1("@opencode/BrowserTunnelHost", {
  defaultValue: () => void 0
});
function createGlobalLimits(input = {}) {
  const maxStreams = input.maxStreams ?? 512;
  const maxPendingConnects = input.maxPendingConnects ?? 128;
  const maxBufferedBytes = input.maxBufferedBytes ?? 64 * 1024 * 1024;
  let streams = 0;
  let pendingConnects = 0;
  let bufferedBytes = 0;
  return {
    maxStreams,
    maxPendingConnects,
    maxBufferedBytes,
    tryAcquireStream() {
      if (streams >= maxStreams) return false;
      streams += 1;
      return true;
    },
    releaseStream() {
      streams = Math.max(0, streams - 1);
    },
    tryAcquirePendingConnect() {
      if (pendingConnects >= maxPendingConnects) return false;
      pendingConnects += 1;
      return true;
    },
    releasePendingConnect() {
      pendingConnects = Math.max(0, pendingConnects - 1);
    },
    tryReserveBytes(bytes) {
      if (bytes <= 0) return true;
      if (bufferedBytes + bytes > maxBufferedBytes) return false;
      bufferedBytes += bytes;
      return true;
    },
    releaseBytes(bytes) {
      if (bytes <= 0) return;
      bufferedBytes = Math.max(0, bufferedBytes - bytes);
    }
  };
}
const defaultGlobalLimits = createGlobalLimits();

export { BROWSER_TUNNEL_PATH, CLOSE_ATTACHMENT_CLOSED, CLOSE_ATTACHMENT_REPLACED, Reference, STREAM_CAPABILITY, createGlobalLimits, defaultGlobalLimits };
