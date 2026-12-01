import * as SessionPrompt from "./prompt.mjs";
import { FileAttachment, Base64 } from '../../../schema/src/prompt.mjs';
import '../../../schema/src/prompt-input.mjs';
import { UserPayload } from '../../../schema/src/session-inbox.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import path__default from 'path';
import { fileURLToPath } from 'url';
import { Service as Service$2 } from '../database/database.mjs';
import { Service as Service$3 } from '../image.mjs';
import { detect } from '../mime.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service } from '../plugin/hooks.mjs';
import { Service as Service$1, prepare as prepare$1 } from '../skill.mjs';
import { read } from './blob.mjs';
import { SkillNotFoundError, AttachmentError } from './error.mjs';
import { Ref, refHash } from './stored.mjs';
import { fn, forEach, gen, orDie, try as try_, mapError, catchTag, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const RESIZABLE_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"]);
const prepare = fn("SessionPrompt.prepare")(function* (request) {
  const fs = yield* FSUtil.Service;
  yield* awaitActivation;
  const hooks = yield* Service;
  const event = yield* hooks.trigger("session", "prompt", {
    sessionID: request.session.id,
    messageID: request.messageID,
    prompt: structuredClone({
      text: request.input.text,
      files: request.input.files?.slice(),
      agents: request.input.agents?.slice(),
      skills: request.input.skills?.slice()
    }),
    metadata: structuredClone(request.input.metadata),
    delivery: request.input.delivery ?? "steer"
  });
  const input = event.prompt;
  const files = input.files ? yield* forEach(input.files, materializeAttachment, { concurrency: 8 }) : void 0;
  const requested = input.skills;
  const selected = yield* gen(function* () {
    if (!requested?.length) return void 0;
    const skillService = yield* Service$1;
    const prepared = /* @__PURE__ */ new Map();
    return yield* forEach(
      requested,
      (attachment) => gen(function* () {
        const name = prepared.get(attachment.id);
        if (name !== void 0) return { id: attachment.id, name, mention: attachment.mention };
        const skill = yield* skillService.get(attachment.id);
        if (!skill) return yield* new SkillNotFoundError({ skill: attachment.id });
        prepared.set(skill.id, skill.name);
        const content = yield* skillService.instructions(skill.id);
        const files2 = yield* skillService.files(skill.id);
        return {
          id: skill.id,
          name: skill.name,
          text: (yield* prepare$1(fs, { ...skill, content }, files2).pipe(orDie)).output,
          mention: attachment.mention
        };
      })
    );
  });
  return {
    type: "user",
    payload: UserPayload.make({
      text: input.text,
      agents: input.agents,
      files,
      skills: selected?.length ? selected : void 0,
      metadata: event.metadata
    }),
    delivery: event.delivery
  };
});
const materializeAttachment = fn("SessionPrompt.materializeAttachment")(function* (input) {
  const ref = decodeUnknownOption(Ref)(input.uri);
  if (isSome(ref)) {
    const blob = yield* readBlobAttachment(ref.value);
    return FileAttachment.create({
      data: Base64.make(Buffer.from(blob.data).toString("base64")),
      mime: blob.mime,
      source: input.source ?? { type: "inline" },
      name: input.name,
      description: input.description,
      mention: input.mention
    });
  }
  const label = attachmentLabel(input);
  const resolved = input.uri.startsWith("data:") ? {
    bytes: yield* decodeDataURL(input.uri, label),
    source: input.source ?? { type: "inline" },
    start: void 0,
    end: void 0,
    name: void 0,
    mime: void 0
  } : yield* readFileAttachment(input.uri);
  if (resolved.bytes.byteLength > MAX_ATTACHMENT_BYTES)
    return yield* new AttachmentError({
      uri: label,
      message: `Attachment exceeds the ${MAX_ATTACHMENT_BYTES} byte limit: ${label}`
    });
  const mime = resolved.mime ?? detect(resolved.bytes);
  const content = mime === "text/plain" && resolved.start !== void 0 ? Buffer.from(
    Buffer.from(resolved.bytes).toString("utf8").split("\n").slice(resolved.start - 1, resolved.end).join("\n")
  ) : resolved.bytes;
  const normalized = yield* normalizeImageAttachment(input, Buffer.from(content).toString("base64"), mime);
  return FileAttachment.create({
    data: normalized.data,
    mime: normalized.mime,
    source: resolved.source,
    name: input.name ?? resolved.name,
    description: input.description,
    mention: input.mention
  });
});
const normalizeImageAttachment = fn("SessionPrompt.normalizeImageAttachment")(function* (input, data, mime) {
  if (!RESIZABLE_IMAGE_MIMES.has(mime)) return { data: Base64.make(data), mime };
  const image = yield* Service$3;
  const label = attachmentLabel(input);
  const content = { uri: label, content: data, encoding: "base64", mime };
  const normalized = yield* image.normalize(label, content).pipe(
    catchTag("Image.ResizerUnavailableError", () => succeed(content)),
    mapError((error) => new AttachmentError({ uri: label, message: error.message }))
  );
  return { data: Base64.make(normalized.content), mime: normalized.mime };
});
const readBlobAttachment = fn("SessionPrompt.readBlobAttachment")(function* (uri) {
  const { db } = yield* Service$2;
  const blob = yield* read(db, refHash(uri));
  if (!blob) return yield* new AttachmentError({ uri, message: `Attachment is no longer stored: ${uri}` });
  return blob;
});
const readFileAttachment = fn("SessionPrompt.readFileAttachment")(function* (uri) {
  const fs = yield* FSUtil.Service;
  const url = yield* try_({
    try: () => new URL(uri),
    catch: () => new AttachmentError({ uri, message: `Invalid attachment URI: ${uri}` })
  });
  if (url.protocol !== "file:")
    return yield* new AttachmentError({ uri, message: `Unsupported attachment URI: ${uri}` });
  const start = positiveInt(url.searchParams.get("start"));
  const end = positiveInt(url.searchParams.get("end"));
  const target = yield* try_({
    try: () => {
      url.search = "";
      url.hash = "";
      return fileURLToPath(url);
    },
    catch: () => new AttachmentError({ uri, message: `Invalid file URI: ${uri}` })
  });
  const info = yield* fs.stat(target).pipe(mapError(() => new AttachmentError({ uri, message: `Unable to read attachment: ${uri}` })));
  if (info.type === "Directory") {
    const entries = yield* fs.readDirectoryEntries(target).pipe(mapError(() => new AttachmentError({ uri, message: `Unable to read attachment: ${uri}` })));
    return {
      bytes: Buffer.from(
        entries.filter((entry) => entry.type === "File" || entry.type === "Directory").sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === "Directory" ? -1 : 1).map((entry) => entry.name + (entry.type === "Directory" ? path__default.sep : "")).join("\n")
      ),
      source: { type: "uri", uri },
      start: void 0,
      end: void 0,
      name: path__default.basename(target),
      mime: "application/x-directory"
    };
  }
  if (info.type !== "File") return yield* new AttachmentError({ uri, message: `Attachment is not a file: ${uri}` });
  if (Number(info.size) > MAX_ATTACHMENT_BYTES)
    return yield* new AttachmentError({
      uri,
      message: `Attachment exceeds the ${MAX_ATTACHMENT_BYTES} byte limit: ${uri}`
    });
  const bytes = yield* fs.readFile(target).pipe(mapError(() => new AttachmentError({ uri, message: `Unable to read attachment: ${uri}` })));
  return { bytes, source: { type: "uri", uri }, start, end, name: path__default.basename(target), mime: void 0 };
});
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
function attachmentLabel(input) {
  return input.name ?? (input.uri.startsWith("data:") ? "inline attachment" : input.uri);
}
function decodeDataURL(uri, label) {
  return try_({
    try: () => {
      const comma = uri.indexOf(",");
      if (comma === -1) throw new Error("Invalid data URL");
      const metadata = uri.slice(5, comma);
      const payload = uri.slice(comma + 1);
      if (!metadata.split(";").some((part) => part.toLowerCase() === "base64"))
        return Buffer.from(decodeURIComponent(payload));
      const bytes = Buffer.from(payload, "base64");
      if (bytes.toString("base64") !== payload) throw new Error("Non-canonical base64");
      return bytes;
    },
    catch: () => new AttachmentError({ uri: label, message: `Invalid attachment data URL: ${label}` })
  });
}
function positiveInt(value) {
  if (value === null) return;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : void 0;
}

export { prepare };
