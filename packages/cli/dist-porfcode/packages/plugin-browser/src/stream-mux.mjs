import * as StreamMux from "./stream-mux.mjs";
import { randomBytes } from 'node:crypto';
import { resolveAndConnect, EgressDeniedError } from './egress-policy.mjs';
import { decodeFrame, FrameType, encodeFrame, ResetCode, MAX_STREAM_WINDOW_BYTES, MAX_ATTACHMENT_BUFFERED_BYTES, MAX_PENDING_CONNECTS_PER_ATTACHMENT, MAX_STREAMS_PER_ATTACHMENT, MAX_WS_BUFFERED_BYTES, DEFAULT_STREAM_WINDOW_BYTES, MAX_FRAME_PAYLOAD_BYTES, FRAME_DATA_CHUNK_BYTES } from './stream-wire.mjs';
import { CLOSE_ATTACHMENT_REPLACED, CLOSE_ATTACHMENT_CLOSED, defaultGlobalLimits } from './tunnel-host.mjs';

const WS_OPEN = 1;
const MAX_INFLIGHT_WS_SENDS = 16;
const DRAIN_RETRY_MS = 4;
function resolveConfig(options) {
  const streamWindowBytes = clamp(
    options.streamWindowBytes ?? DEFAULT_STREAM_WINDOW_BYTES,
    4096,
    MAX_STREAM_WINDOW_BYTES
  );
  const creditBatchBytes = Math.max(
    1,
    Math.min(options.creditBatchBytes ?? Math.min(256 * 1024, Math.floor(streamWindowBytes / 4)), streamWindowBytes)
  );
  const frameChunkBytes = clamp(
    options.frameChunkBytes ?? FRAME_DATA_CHUNK_BYTES,
    1024,
    MAX_FRAME_PAYLOAD_BYTES
  );
  const maxWsBufferedBytes = Math.max(frameChunkBytes, options.maxWsBufferedBytes ?? MAX_WS_BUFFERED_BYTES);
  const maxStreams = Math.max(1, options.maxStreams ?? MAX_STREAMS_PER_ATTACHMENT);
  const maxPendingConnects = Math.max(1, options.maxPendingConnects ?? MAX_PENDING_CONNECTS_PER_ATTACHMENT);
  const maxAttachmentBufferedBytes = Math.max(
    streamWindowBytes,
    options.maxAttachmentBufferedBytes ?? MAX_ATTACHMENT_BUFFERED_BYTES
  );
  const streamOutboundHighWaterBytes = Math.max(
    frameChunkBytes,
    options.streamOutboundHighWaterBytes ?? Math.min(256 * 1024, streamWindowBytes)
  );
  const streamOutboundLowWaterBytes = Math.max(frameChunkBytes, Math.floor(streamOutboundHighWaterBytes / 2));
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? 25e3;
  const heartbeatTimeoutMs = options.heartbeatTimeoutMs ?? 6e4;
  const globalLimits = options.globalLimits ?? defaultGlobalLimits;
  return {
    streamWindowBytes,
    creditBatchBytes,
    frameChunkBytes,
    maxWsBufferedBytes,
    maxStreams,
    maxPendingConnects,
    maxAttachmentBufferedBytes,
    streamOutboundHighWaterBytes,
    streamOutboundLowWaterBytes,
    heartbeatIntervalMs,
    heartbeatTimeoutMs,
    globalLimits
  };
}
function createFrameWriter(socket, maxWsBufferedBytes, onWriteError) {
  const controlQueue = [];
  const roundRobin = [];
  let closed = false;
  let inFlightSends = 0;
  let pumping = false;
  let drainTimer;
  const scheduleDrainCheck = () => {
    if (closed || drainTimer) return;
    drainTimer = setTimeout(() => {
      drainTimer = void 0;
      pump();
    }, DRAIN_RETRY_MS);
    drainTimer.unref?.();
  };
  const pump = () => {
    if (closed || pumping || socket.readyState !== WS_OPEN) return;
    pumping = true;
    try {
      while (!closed && socket.readyState === WS_OPEN && inFlightSends < MAX_INFLIGHT_WS_SENDS) {
        const buffered = socket.bufferedAmount;
        if (controlQueue.length > 0 && (inFlightSends === 0 || buffered < maxWsBufferedBytes * 2)) {
          const frame2 = controlQueue.shift();
          sendOne(frame2);
          continue;
        }
        if (buffered >= maxWsBufferedBytes) {
          scheduleDrainCheck();
          break;
        }
        if (roundRobin.length === 0) break;
        const stream = roundRobin.shift();
        stream.inRoundRobin = false;
        const frame = stream.nextOutboundFrame();
        if (stream.hasWritableOutput() && !stream.inRoundRobin) {
          stream.inRoundRobin = true;
          roundRobin.push(stream);
        }
        if (frame) sendOne(frame);
      }
    } finally {
      pumping = false;
    }
  };
  const sendOne = (frame) => {
    inFlightSends += 1;
    try {
      socket.send(frame, (error) => {
        inFlightSends = Math.max(0, inFlightSends - 1);
        if (error && !closed) {
          onWriteError(error);
          return;
        }
        pump();
      });
    } catch (error) {
      inFlightSends = Math.max(0, inFlightSends - 1);
      onWriteError(asError(error));
    }
  };
  return {
    enqueueControl(frame) {
      if (closed) return;
      controlQueue.push(encodeFrame(frame));
      pump();
    },
    markWritable(stream) {
      if (closed || stream.inRoundRobin || !stream.hasWritableOutput()) return;
      stream.inRoundRobin = true;
      roundRobin.push(stream);
      pump();
    },
    kick() {
      pump();
    },
    close() {
      closed = true;
      controlQueue.length = 0;
      roundRobin.length = 0;
      if (drainTimer) {
        clearTimeout(drainTimer);
        drainTimer = void 0;
      }
    }
  };
}
function startHeartbeat(socket, writer, intervalMs, timeoutMs, onTimeout) {
  let lastHeard = Date.now();
  const heard = () => {
    lastHeard = Date.now();
  };
  const offPong = socket.onPong?.(heard);
  let timer;
  if (intervalMs > 0) {
    timer = setInterval(() => {
      if (Date.now() - lastHeard > timeoutMs) {
        onTimeout();
        return;
      }
      if (socket.readyState !== WS_OPEN) return;
      socket.ping?.();
      writer.enqueueControl({ type: FrameType.PING, token: randomBytes(8) });
    }, intervalMs);
    timer.unref?.();
  }
  return {
    heard,
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = void 0;
      }
      offPong?.();
    }
  };
}
function createServerMux(socket, options) {
  const cfg = resolveConfig(options);
  const connectTarget = options.connect ?? resolveAndConnect;
  const closedDeferred = Promise.withResolvers();
  let closed = false;
  let attachmentBytes = 0;
  let pendingConnects = 0;
  const streams = /* @__PURE__ */ new Map();
  const reserveBytes = (bytes) => {
    if (bytes <= 0) return true;
    if (attachmentBytes + bytes > cfg.maxAttachmentBufferedBytes) return false;
    if (!cfg.globalLimits.tryReserveBytes(bytes)) return false;
    attachmentBytes += bytes;
    return true;
  };
  const releaseBytes = (bytes) => {
    if (bytes <= 0) return;
    attachmentBytes = Math.max(0, attachmentBytes - bytes);
    cfg.globalLimits.releaseBytes(bytes);
  };
  const writer = createFrameWriter(socket, cfg.maxWsBufferedBytes, () => {
    shutdown(1006, "write failed", false);
  });
  const heartbeat = startHeartbeat(socket, writer, cfg.heartbeatIntervalMs, cfg.heartbeatTimeoutMs, () => {
    shutdown(1001, "heartbeat timeout", true);
  });
  const cleanupStream = (stream, sendReset) => {
    if (stream.status === "closed") return;
    const wasConnecting = stream.status === "connecting";
    stream.status = "closed";
    streams.delete(stream.id);
    cfg.globalLimits.releaseStream();
    if (wasConnecting) {
      pendingConnects = Math.max(0, pendingConnects - 1);
      cfg.globalLimits.releasePendingConnect();
      stream.connectAbort.abort();
    }
    if (stream.inboundPendingBytes > 0) {
      releaseBytes(stream.inboundPendingBytes);
      stream.inboundPendingBytes = 0;
    }
    if (stream.outboundBytes > 0) {
      releaseBytes(stream.outboundBytes);
      stream.outboundBytes = 0;
    }
    stream.outboundChunks.length = 0;
    stream.outboundOffset = 0;
    stream.target?.destroy();
    stream.target = void 0;
    if (sendReset && !closed) {
      writer.enqueueControl({
        type: FrameType.RESET,
        streamID: stream.id,
        code: sendReset.code,
        reason: sendReset.reason
      });
    }
  };
  const maybeFinishStream = (stream) => {
    if (stream.status === "open" && stream.inboundFinReceived && stream.outboundFinSent) {
      cleanupStream(stream);
    }
  };
  const protocolFail = (reason) => {
    if (closed) return;
    writer.enqueueControl({ type: FrameType.GOAWAY, code: ResetCode.PROTOCOL_ERROR, reason });
    shutdown(1002, reason, false);
  };
  const handleOpen = (frame) => {
    if (streams.has(frame.streamID)) {
      protocolFail(`Duplicate streamID ${frame.streamID}.`);
      return;
    }
    if (streams.size >= cfg.maxStreams || pendingConnects >= cfg.maxPendingConnects) {
      writer.enqueueControl({
        type: FrameType.RESET,
        streamID: frame.streamID,
        code: ResetCode.LIMIT_EXCEEDED,
        reason: "Browser attachment stream limit exceeded."
      });
      return;
    }
    if (!cfg.globalLimits.tryAcquireStream()) {
      writer.enqueueControl({
        type: FrameType.RESET,
        streamID: frame.streamID,
        code: ResetCode.LIMIT_EXCEEDED,
        reason: "Server browser stream capacity reached."
      });
      return;
    }
    if (!cfg.globalLimits.tryAcquirePendingConnect()) {
      cfg.globalLimits.releaseStream();
      writer.enqueueControl({
        type: FrameType.RESET,
        streamID: frame.streamID,
        code: ResetCode.LIMIT_EXCEEDED,
        reason: "Server pending connect capacity reached."
      });
      return;
    }
    pendingConnects += 1;
    const stream = {
      id: frame.streamID,
      status: "connecting",
      connectAbort: new AbortController(),
      sendWindow: frame.initialWindow,
      recvWindow: cfg.streamWindowBytes,
      consumedSinceCredit: 0,
      inboundPendingBytes: 0,
      outboundChunks: [],
      outboundOffset: 0,
      outboundBytes: 0,
      outboundFinPending: false,
      outboundFinSent: false,
      inboundFinReceived: false,
      paused: false,
      inRoundRobin: false,
      hasWritableOutput() {
        if (stream.status !== "open") return false;
        if (stream.outboundBytes > 0 && stream.sendWindow > 0) return true;
        return stream.outboundBytes === 0 && stream.outboundFinPending && !stream.outboundFinSent;
      },
      nextOutboundFrame() {
        if (stream.status !== "open") return void 0;
        if (stream.outboundBytes > 0 && stream.sendWindow > 0) {
          const maxTake = Math.min(cfg.frameChunkBytes, stream.sendWindow);
          const slice = takeChunk(stream.outboundChunks, stream.outboundOffset, maxTake);
          stream.outboundOffset = slice.nextOffset;
          stream.outboundBytes -= slice.bytes.byteLength;
          stream.sendWindow -= slice.bytes.byteLength;
          releaseBytes(slice.bytes.byteLength);
          if (stream.paused && stream.outboundBytes <= cfg.streamOutboundLowWaterBytes && stream.sendWindow > 0) {
            stream.paused = false;
            stream.target?.resume();
          }
          return encodeFrame({
            type: FrameType.DATA,
            streamID: stream.id,
            data: slice.bytes
          });
        }
        if (stream.outboundBytes === 0 && stream.outboundFinPending && !stream.outboundFinSent) {
          stream.outboundFinSent = true;
          const encoded = encodeFrame({ type: FrameType.FIN, streamID: stream.id });
          maybeFinishStream(stream);
          return encoded;
        }
        return void 0;
      }
    };
    streams.set(stream.id, stream);
    void connectTarget(
      { host: frame.host, port: frame.port },
      options.policy,
      { signal: stream.connectAbort.signal, timeoutMs: options.connectTimeoutMs ?? 1e4 }
    ).then(
      (targetSocket) => {
        if (closed || stream.status !== "connecting") {
          targetSocket.destroy();
          return;
        }
        pendingConnects = Math.max(0, pendingConnects - 1);
        cfg.globalLimits.releasePendingConnect();
        stream.status = "open";
        stream.target = targetSocket;
        writer.enqueueControl({
          type: FrameType.OPENED,
          streamID: stream.id,
          initialWindow: stream.recvWindow
        });
        targetSocket.on("data", (chunk) => {
          if (closed || stream.status !== "open") return;
          const copy = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength).slice();
          if (!reserveBytes(copy.byteLength)) {
            cleanupStream(stream, {
              code: ResetCode.LIMIT_EXCEEDED,
              reason: "Attachment buffer limit exceeded."
            });
            return;
          }
          stream.outboundChunks.push(copy);
          stream.outboundBytes += copy.byteLength;
          if (stream.outboundBytes >= cfg.streamOutboundHighWaterBytes || stream.sendWindow === 0) {
            stream.paused = true;
            targetSocket.pause();
          }
          writer.markWritable(stream);
        });
        targetSocket.once("end", () => {
          if (closed || stream.status !== "open") return;
          stream.outboundFinPending = true;
          writer.markWritable(stream);
        });
        targetSocket.on("error", (error) => {
          if (closed || stream.status !== "open") return;
          cleanupStream(stream, { code: ResetCode.INTERNAL_ERROR, reason: error.message.slice(0, 200) });
        });
        targetSocket.once("close", (hadError) => {
          if (closed || stream.status !== "open") return;
          if (hadError) {
            cleanupStream(stream, { code: ResetCode.INTERNAL_ERROR, reason: "Target socket closed with error." });
            return;
          }
          if (!stream.outboundFinPending && !stream.outboundFinSent) {
            stream.outboundFinPending = true;
            writer.markWritable(stream);
          }
        });
      },
      (cause) => {
        if (closed || stream.status !== "connecting") return;
        const error = asError(cause);
        const code = error instanceof EgressDeniedError ? ResetCode.POLICY_DENIED : ResetCode.CONNECT_FAILED;
        cleanupStream(stream, { code, reason: error.message.slice(0, 200) });
      }
    );
  };
  const handleData = (frame) => {
    const stream = streams.get(frame.streamID);
    if (!stream) return;
    if (stream.status !== "open" || !stream.target || stream.inboundFinReceived) {
      cleanupStream(stream, { code: ResetCode.PROTOCOL_ERROR, reason: "DATA on non-writable stream." });
      return;
    }
    const len = frame.data.byteLength;
    if (len > stream.recvWindow) {
      cleanupStream(stream, { code: ResetCode.PROTOCOL_ERROR, reason: "Stream receive window exceeded." });
      return;
    }
    if (!reserveBytes(len)) {
      cleanupStream(stream, { code: ResetCode.LIMIT_EXCEEDED, reason: "Attachment inbound buffer limit exceeded." });
      return;
    }
    stream.recvWindow -= len;
    stream.inboundPendingBytes += len;
    let drained = false;
    stream.target.write(frame.data, (error) => {
      if (drained) return;
      drained = true;
      if (stream.inboundPendingBytes >= len) {
        stream.inboundPendingBytes -= len;
        releaseBytes(len);
      }
      if (closed || stream.status !== "open") return;
      if (error) {
        cleanupStream(stream, { code: ResetCode.INTERNAL_ERROR, reason: error.message.slice(0, 200) });
        return;
      }
      stream.consumedSinceCredit += len;
      if (!stream.inboundFinReceived && stream.consumedSinceCredit >= cfg.creditBatchBytes) {
        const delta = stream.consumedSinceCredit;
        stream.consumedSinceCredit = 0;
        stream.recvWindow += delta;
        writer.enqueueControl({ type: FrameType.WINDOW_UPDATE, streamID: stream.id, delta });
      }
    });
  };
  const handleWindowUpdate = (frame) => {
    const stream = streams.get(frame.streamID);
    if (!stream || stream.status === "closed") return;
    if (stream.sendWindow + frame.delta > MAX_STREAM_WINDOW_BYTES) {
      cleanupStream(stream, { code: ResetCode.PROTOCOL_ERROR, reason: "Send window overflow." });
      return;
    }
    stream.sendWindow += frame.delta;
    if (stream.status === "open") {
      writer.markWritable(stream);
      if (stream.paused && stream.outboundBytes <= cfg.streamOutboundLowWaterBytes && stream.sendWindow > 0) {
        stream.paused = false;
        stream.target?.resume();
      }
    }
  };
  const handleFin = (frame) => {
    const stream = streams.get(frame.streamID);
    if (!stream || stream.status !== "open" || !stream.target) return;
    if (stream.inboundFinReceived) return;
    stream.inboundFinReceived = true;
    stream.target.end();
    maybeFinishStream(stream);
  };
  const handleReset = (frame) => {
    const stream = streams.get(frame.streamID);
    if (!stream) return;
    cleanupStream(stream);
  };
  const offMessage = socket.onMessage((raw) => {
    if (closed) return;
    heartbeat.heard();
    if (typeof raw === "string") {
      protocolFail("Text WebSocket frames are not permitted on browser stream tunnel.");
      return;
    }
    let frame;
    try {
      frame = decodeFrame(raw);
    } catch (error) {
      protocolFail(asError(error).message);
      return;
    }
    switch (frame.type) {
      case FrameType.OPEN:
        handleOpen(frame);
        return;
      case FrameType.DATA:
        handleData(frame);
        return;
      case FrameType.WINDOW_UPDATE:
        handleWindowUpdate(frame);
        return;
      case FrameType.FIN:
        handleFin(frame);
        return;
      case FrameType.RESET:
        handleReset(frame);
        return;
      case FrameType.PING:
        writer.enqueueControl({ type: FrameType.PONG, token: frame.token });
        return;
      case FrameType.PONG:
        return;
      case FrameType.GOAWAY:
        shutdown(1e3, frame.reason || "peer goaway", false);
        return;
      case FrameType.OPENED:
        protocolFail("Client may not send OPENED frames.");
        return;
    }
  });
  const offClose = socket.onClose((code, reason) => {
    shutdown(code, reason, false);
  });
  const offError = socket.onError((error) => {
    shutdown(1006, error.message, true);
  });
  function shutdown(code, reason, terminate) {
    if (closed) return;
    closed = true;
    heartbeat.stop();
    offMessage();
    offClose();
    offError();
    for (const stream of Array.from(streams.values())) {
      cleanupStream(stream);
    }
    writer.close();
    try {
      if (terminate) socket.terminate();
      else if (socket.readyState === WS_OPEN) socket.close(code, reason.slice(0, 120));
    } catch {
    }
    closedDeferred.resolve({
      code,
      reason,
      replaced: code === CLOSE_ATTACHMENT_REPLACED
    });
  }
  return {
    closed: closedDeferred.promise,
    activeStreams: () => streams.size,
    bufferedBytes: () => attachmentBytes,
    close(code = CLOSE_ATTACHMENT_CLOSED, reason = "attachment closed") {
      if (closed) return;
      if (socket.readyState === WS_OPEN) {
        try {
          socket.send(
            encodeFrame({
              type: FrameType.GOAWAY,
              code: ResetCode.ATTACHMENT_CLOSED,
              reason
            })
          );
        } catch {
        }
      }
      shutdown(code, reason, false);
    }
  };
}
function takeChunk(chunks, offset, maxBytes) {
  const head = chunks[0];
  const available = head.byteLength - offset;
  if (available <= maxBytes) {
    chunks.shift();
    return {
      bytes: offset === 0 ? head : head.subarray(offset),
      nextOffset: 0
    };
  }
  return {
    bytes: head.subarray(offset, offset + maxBytes),
    nextOffset: offset + maxBytes
  };
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function asError(error) {
  return error instanceof Error ? error : new Error(String(error));
}

export { createServerMux };
