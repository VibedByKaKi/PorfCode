import { Service } from '../../../client/src/effect/service.mjs';
import { make } from '../../../client/src/promise/client.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { noTimeoutFetch } from '../../../util/src/no-timeout-fetch.mjs';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path__default from 'node:path';
import { readStdinIfReady, readStdin } from '../util/io.mjs';
import '../services/server-connection.mjs';
import { parseSessionTargetModel, createWorktreeLocation, resolveSessionTarget } from '../session-target.mjs';
import { toolInlineInfo } from '../../../tui/src/mini/tool.mjs';
import { runNonInteractivePrompt } from './noninteractive.mjs';
import { error, println, Style, empty } from './ui.mjs';
import { session } from '../env.mjs';
import { errorMessage } from '../util/error.mjs';

class RunTargetError extends Error {
  constructor(message, sessionID) {
    super(message);
    this.sessionID = sessionID;
  }
}
const ATTACH_FILE_MAX_BYTES = 10 * 1024 * 1024;
const PIPED_INPUT_GRACE_MS = 1e3;
function runNonInteractive(input, signal) {
  return run(input, signal).catch((error) => reportRunError(input, errorMessage(error)));
}
async function run(input, signal) {
  if (input.fork && !input.continue && !input.session) fail("--fork requires --continue or --session");
  if (input.worktree !== void 0 && (input.continue || input.session))
    fail("--worktree starts a new session and cannot be combined with --continue or --session");
  const directory = process.cwd();
  const argument = input.message.join(" ") || void 0;
  const piped = process.stdin.isTTY ? void 0 : argument ? await readStdinIfReady(PIPED_INPUT_GRACE_MS) : await readStdin();
  const message = mergeInput(argument, piped);
  if (!message?.trim()) fail("You must provide a message");
  const files = await Promise.all(input.file.map((file) => prepareFile(file, directory)));
  return execute(input, { directory, message, files }, input.server.endpoint, signal);
}
async function execute(input, prepared, endpoint, signal) {
  const client$1 = make({
    baseUrl: endpoint.url,
    headers: Service.headers(endpoint),
    // Bun's default five-minute deadline terminates the event stream used by long-running sessions.
    fetch: noTimeoutFetch
  });
  const explicit = parseRunModel(input.model);
  const location = { directory: prepared.directory };
  const worktree = input.worktree === void 0 ? void 0 : await createWorktreeLocation({
    client: client$1,
    location,
    name: input.worktree === true ? void 0 : input.worktree
  });
  if (worktree) println(Style.TEXT_DIM + "worktree " + worktree.root + Style.TEXT_NORMAL);
  const target = await resolveSessionTarget({
    client: client$1,
    location: worktree ? { directory: worktree.directory } : location,
    continue: input.continue,
    session: input.session,
    fork: input.fork,
    model: explicit ? { providerID: explicit.model.providerID, id: explicit.model.modelID, variant: explicit.variant } : void 0,
    agent: input.agent,
    environment: input.server.service ? session() : void 0,
    prepare: async (next) => {
      if (explicit?.variant && !next.model)
        throw new RunTargetError("Cannot select a variant before selecting a model", next.session?.id);
      return { model: next.model, agent: next.agent };
    }
  }).catch((error) => {
    if (!(error instanceof RunTargetError)) throw error;
    reportRunError(input, error.message, error.sessionID);
    return void 0;
  });
  if (!target) return;
  const title = !target.resume && input.title !== void 0 ? input.title || prepared.message.slice(0, 50) + (prepared.message.length > 50 ? "..." : "") : void 0;
  const archived = input.archived && (!target.resume || input.fork) ? true : void 0;
  if (title !== void 0 || archived) {
    await client$1.session.update({ sessionID: target.session.id, title, archived });
  }
  await runNonInteractivePrompt({
    client: client$1,
    sessionID: target.session.id,
    location: target.location,
    message: [prepared.message, ...prepared.files.flatMap((file) => "text" in file ? [file.text] : [])].join("\n\n"),
    files: prepared.files.flatMap((file) => "attachment" in file ? [file.attachment] : []),
    agent: target.agent,
    model: target.model,
    thinking: input.thinking ?? false,
    format: input.format,
    auto: input.auto ?? false,
    standalone: input.server.standalone ?? false,
    signal,
    renderTool: (part) => renderTool(part, target.location.directory),
    renderToolError: (part) => renderToolError(part, target.location.directory)
  }).catch((error) => reportRunError(input, errorMessage(error), target.session.id));
}
function mergeInput(message, piped) {
  if (!message) return piped || void 0;
  if (!piped) return message;
  return message + "\n" + piped;
}
function parseRunModel(value) {
  const ref = parseSessionTargetModel(value);
  if (!ref) return;
  return {
    model: { providerID: ref.providerID, modelID: ref.id },
    variant: ref.variant
  };
}
async function prepareFile(input, directory) {
  const file = path__default.resolve(directory, input);
  const handle = await open(file, process.platform === "win32" ? "r" : constants.O_RDONLY | constants.O_NONBLOCK).catch(
    () => fail(`File not found: ${input}`)
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > ATTACH_FILE_MAX_BYTES)
      fail(`Cannot attach a directory, special file, or file larger than 10 MiB: ${input}`);
    const content = Buffer.alloc(Number(stat.size));
    let offset = 0;
    while (offset < content.length) {
      const read = await handle.read(content, offset, content.length - offset, offset);
      if (read.bytesRead === 0) break;
      offset += read.bytesRead;
    }
    const bytes = content.subarray(0, offset);
    const detected = FSUtil.mimeType(file);
    const text = bytes.toString("utf8");
    const mime = detected.startsWith("image/") || detected === "application/pdf" ? detected : !isBinaryContent(bytes) && Buffer.from(text, "utf8").equals(bytes) ? "text/plain" : detected;
    const name = path__default.basename(file);
    if (mime === "text/plain") return { text: `<file name="${name}">
${text}
</file>` };
    return { attachment: { uri: `data:${mime};base64,${bytes.toString("base64")}`, name } };
  } finally {
    await handle.close();
  }
}
function isBinaryContent(bytes) {
  if (bytes.length === 0) return false;
  if (bytes.includes(0)) return true;
  return bytes.reduce((count, byte) => count + Number(byte < 9 || byte > 13 && byte < 32), 0) / bytes.length > 0.3;
}
async function renderTool(part, directory) {
  const info = toolInlineInfo(part, directory);
  if (info.mode === "block") {
    empty();
    println(Style.TEXT_NORMAL + info.icon, Style.TEXT_NORMAL + info.title);
    if (info.body?.trim()) println(info.body);
    empty();
    return;
  }
  println(
    Style.TEXT_NORMAL + info.icon,
    Style.TEXT_NORMAL + info.title,
    info.description ? Style.TEXT_DIM + info.description + Style.TEXT_NORMAL : ""
  );
}
async function renderToolError(part, directory) {
  const info = toolInlineInfo(part, directory);
  println(Style.TEXT_NORMAL + "✗", Style.TEXT_NORMAL + `${info.title} failed`);
}
function reportRunError(input, message, sessionID) {
  process.exitCode = 1;
  if (input.format === "json") {
    process.stdout.write(
      JSON.stringify({
        type: "error",
        timestamp: Date.now(),
        sessionID: sessionID ?? "",
        error: { type: "unknown", message }
      }) + "\n"
    );
    return;
  }
  error(message);
}
function fail(message) {
  throw new Error(message);
}

export { mergeInput, parseRunModel, reportRunError, runNonInteractive };
