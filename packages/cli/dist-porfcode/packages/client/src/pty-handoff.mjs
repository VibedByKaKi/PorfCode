import * as PtyHandoff from "./pty-handoff.mjs";
import { rm, readFile, writeFile, rename } from 'node:fs/promises';
import { headers } from './service-probe.mjs';

async function prepare(file, info, timeout) {
  const existing = await read(file);
  if (existing !== void 0 && existing.expiresAt > Date.now() && same(existing.source, info)) return;
  const { OpenCode } = await import('./promise/index.mjs');
  const client = OpenCode.make({
    baseUrl: info.url,
    headers: headers({
      url: info.url,
      auth: info.password === void 0 ? void 0 : { type: "basic", username: "opencode", password: info.password }
    })
  });
  const handoff = await client.experimental.persistentPty.handoff({ signal: AbortSignal.timeout(timeout) }).then(parse).catch(async (cause) => {
    const concurrent = await read(file);
    if (concurrent !== void 0 && concurrent.expiresAt > Date.now() && same(concurrent.source, info)) return;
    console.warn("Background service cannot hand off persistent terminals; shutting them down before replacement", cause);
    await client.experimental.persistentPty.shutdown({ signal: AbortSignal.timeout(timeout) }).catch(() => {
    });
    return null;
  });
  if (handoff === void 0) return;
  await publish(file, info, handoff).catch(
    (cause) => console.warn("Failed to publish persistent terminal handoff", cause)
  );
}
function parse(body) {
  if (typeof body !== "object" || body === null || !("handoff" in body))
    throw new Error("Invalid persistent terminal handoff response");
  if (body.handoff === null) return null;
  if (!isHandoff(body.handoff) || body.handoff.expiresAt <= Date.now())
    throw new Error("Invalid or expired persistent terminal handoff");
  return body.handoff;
}
async function publish(file, info, handoff) {
  const temporary = `${file}.pty-handoff.${crypto.randomUUID()}.tmp`;
  await writeFile(
    temporary,
    JSON.stringify({
      source: { id: info.id, pid: info.pid, url: info.url },
      handoff,
      expiresAt: handoff?.expiresAt ?? Date.now() + 3e4
    }),
    { mode: 384, flag: "wx" }
  );
  await rename(temporary, file + ".pty-handoff").finally(() => rm(temporary, { force: true }));
}
async function environment(file, env) {
  const record = await read(file);
  const current = await readFile(file, "utf8").then((text) => JSON.parse(text)).catch(() => void 0);
  const handoff = record !== void 0 && record.expiresAt > Date.now() && (current === void 0 || same(record.source, current)) ? record.handoff : void 0;
  return { ...env, OPENCODE_PTY_HANDOFF: handoff == null ? void 0 : JSON.stringify(handoff) };
}
async function complete(file, info) {
  const record = await read(file);
  if (record !== void 0 && !same(record.source, info)) await clear(file);
}
async function clear(file) {
  await rm(file + ".pty-handoff", { force: true });
}
async function read(file) {
  const value = await readFile(file + ".pty-handoff", "utf8").then((text) => JSON.parse(text)).catch(() => void 0);
  if (typeof value !== "object" || value === null || !("source" in value) || !("handoff" in value)) return;
  if (typeof value.source !== "object" || value.source === null) return;
  if (!("pid" in value.source) || typeof value.source.pid !== "number") return;
  if (!("url" in value.source) || typeof value.source.url !== "string") return;
  if ("id" in value.source && typeof value.source.id !== "string") return;
  if (value.handoff !== null && !isHandoff(value.handoff)) return;
  if (!("expiresAt" in value) || typeof value.expiresAt !== "number" || !Number.isFinite(value.expiresAt)) return;
  return {
    source: {
      id: "id" in value.source && typeof value.source.id === "string" ? value.source.id : void 0,
      pid: value.source.pid,
      url: value.source.url
    },
    handoff: value.handoff,
    expiresAt: value.expiresAt
  };
}
function same(left, right) {
  return left.id === right.id && left.pid === right.pid && left.url === right.url;
}
function isHandoff(value) {
  return typeof value === "object" && value !== null && "directory" in value && typeof value.directory === "string" && "instanceID" in value && typeof value.instanceID === "string" && "ticket" in value && typeof value.ticket === "string" && "expiresAt" in value && typeof value.expiresAt === "number" && Number.isFinite(value.expiresAt);
}

export { clear, complete, environment, prepare };
