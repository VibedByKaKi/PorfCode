import * as SessionModelRequest from "./model-request.mjs";
import { ai } from '../../../ai/src/effect.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$3, Service as Service$3, useragent } from '../app.mjs';
import { join } from '../instructions/index.mjs';
import { DeclinedError } from '../permission.mjs';
import { node as node$1, Service as Service$1 } from '../plugin/hooks.mjs';
import { CancelledError } from '../tool/plugin/question.mjs';
import '../tool.mjs';
import { get } from './affinity.mjs';
import { node as node$2, Service as Service$2 } from './model-transport.mjs';
import './runner/model.mjs';
import '../../../schema/src/session.mjs';
import { make } from './system-prompt.mjs';
import { toLLMMessages } from './runner/to-llm-message.mjs';
import { SystemPart, Message, ToolMessage, AssistantMessage, UserMessage, TextPart } from '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/provider-error.mjs';
import '../../../ai/src/schema/ids.mjs';
import { GENERATION_KEYS, LanguageModel } from '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/media.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, map, catchCauseFilter, fail as fail$1, asVoid, promise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Error } from '../../../schema/src/tool.mjs';
import { isDieReason, isFailReason } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { toWeb, setBody, fromWeb, bodyUint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { toReadableStreamEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fromWeb as fromWeb$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { Service as Service$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const IMAGE_BYTES_TRIGGER = 25 * 1024 * 1024;
const IMAGE_BYTES_TARGET = 15 * 1024 * 1024;
const IMAGE_REMOVED = "[This image was removed to reduce the request size and is no longer visible. Do not make claims about its contents from memory. If needed, retrieve it again with an available tool or ask the user to attach it again.]";
const OUTPUT_TOKEN_FALLBACK = 32e3;
const OUTPUT_TOKEN_MAX = 256e3;
const ESTIMATE_ERROR = 0.15;
const WINDOW_HEADROOM = 0.01;
const OUTPUT_TOKEN_MIN = 1024;
const outputLimit = (limit, inputTokens, headroom = 0) => {
  const requested = Math.min(limit.output > 0 ? limit.output : OUTPUT_TOKEN_FALLBACK, OUTPUT_TOKEN_MAX);
  if (inputTokens === void 0 || limit.context <= 0) return requested;
  const room = Math.floor(limit.context * (1 - headroom)) - inputTokens.measured - Math.ceil(inputTokens.estimated * (1 + ESTIMATE_ERROR));
  return Math.min(requested, Math.max(OUTPUT_TOKEN_MIN, room));
};
const baseTranscript = (input) => {
  const providerMetadataKey = input.model.model.route.providerMetadataKey ?? input.model.model.provider;
  return {
    providerMetadataKey,
    system: [
      SystemPart.make(
        input.agent.system ? input.agent.system : make(input.tools.definitions.map((tool) => tool.name))
      ),
      {
        ...SystemPart.make(join(input.initial)),
        metadata: { experimental: { instructions: input.initial } }
      }
    ].filter((part) => part.text.length > 0),
    // Hooks read each stored message's metadata on the messages built from it; `prepare` strips it before the request.
    messages: input.messages.flatMap(
      (message) => toLLMMessages([message], input.model.ref, providerMetadataKey).map(
        (item) => message.metadata === void 0 || item.id !== message.id ? item : { ...item, metadata: message.metadata }
      )
    )
  };
};
const mimeToModality = (mime) => {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "pdf";
};
const XAI_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp"]);
const unsupportedMedia = (mime, name, capabilities, provider) => {
  const modality = mimeToModality(mime);
  if (!modality) return;
  const unsupported = !capabilities.input.some((item) => item.startsWith(modality)) ? modality : provider === "xai" && modality === "image" && !XAI_IMAGE_MIMES.has(mime.toLowerCase()) ? mime : void 0;
  if (!unsupported) return;
  return `ERROR: Cannot read ${name ? `"${name}"` : modality} (this model does not support ${unsupported} input). Inform the user.`;
};
const mediaBytes = (media) => {
  if (media.source.type === "base64") return media.source.data.length;
  if (media.source.type === "bytes") return Math.ceil(media.source.data.byteLength / 3) * 4;
  return 0;
};
const replaceMedia = (messages, replace) => {
  const media = (part) => {
    const text = replace({ mime: part.media.mediaType, name: part.filename, bytes: () => mediaBytes(part.media) });
    return text === void 0 ? part : TextPart.make(text);
  };
  const toolResult = (part) => {
    if (part.result.type !== "content") return part;
    const result = part.result;
    const value = result.value.map((item) => {
      if (item.type !== "file") return item;
      const text = replace({ mime: item.mime, name: item.name, bytes: () => item.uri.length });
      return text === void 0 ? item : { type: "text", text };
    });
    return value.every((item, index) => item === result.value[index]) ? part : { ...part, result: { ...result, value } };
  };
  return messages.map((message) => {
    switch (message.role) {
      case "system":
        return message;
      case "user": {
        const content = message.content.map((part) => part.type === "media" ? media(part) : part);
        return sameParts(content, message.content) ? message : new UserMessage({ ...message, content });
      }
      case "assistant": {
        const content = message.content.map((part) => {
          if (part.type === "media") return media(part);
          return part.type === "tool-result" ? toolResult(part) : part;
        });
        return sameParts(content, message.content) ? message : new AssistantMessage({ ...message, content });
      }
      case "tool": {
        const content = message.content.map(toolResult);
        return sameParts(content, message.content) ? message : new ToolMessage({ ...message, content });
      }
    }
  });
};
const sameParts = (next, previous) => next.every((part, index) => part === previous[index]);
const unsupportedParts = (messages, capabilities, provider) => replaceMedia(messages, (media) => unsupportedMedia(media.mime, media.name, capabilities, provider));
const boundImages = (messages) => {
  const isImage = (mime) => mime.toLowerCase().startsWith("image/");
  const sizes = messages.flatMap(
    (message) => message.content.flatMap((part) => {
      if (part.type === "media") return isImage(part.media.mediaType) ? [mediaBytes(part.media)] : [];
      if (part.type !== "tool-result" || part.result.type !== "content") return [];
      return part.result.value.flatMap(
        (item) => item.type === "file" && isImage(item.mime) ? [item.uri.length] : []
      );
    })
  );
  let cut = 0;
  let kept = 0;
  for (const size of sizes) {
    kept += size;
    if (kept <= IMAGE_BYTES_TRIGGER) continue;
    while (kept > IMAGE_BYTES_TARGET) kept -= sizes[cut++];
  }
  if (cut === 0) return messages;
  let index = 0;
  return replaceMedia(messages, (media) => {
    if (!isImage(media.mime)) return;
    return index++ < cut ? IMAGE_REMOVED : void 0;
  });
};
class Service extends Service$4()("@opencode/SessionModelRequest") {
}
const layer = effect(
  Service,
  gen(function* () {
    const hooks = yield* Service$1;
    const transport = yield* Service$2;
    const app = yield* Service$3;
    const prepare = fn("SessionModelRequest.prepare")(function* (kind, input, shape) {
      const session = input.session;
      const model = input.model;
      const scope = { sessionID: session.id, agent: input.agent, model: model.ref, kind };
      const tools = input.tools ?? {
        definitions: [],
        execute: () => new Error({ message: "Tools are not available for this request" })
      };
      const given = new Map(
        tools.definitions.map(
          (t) => [{ description: t.description, input: JSON.parse(JSON.stringify(t.inputSchema)) }, t]
        )
      );
      const shaped = yield* shape(
        {
          sessionID: session.id,
          model: model.ref,
          system: input.system,
          messages: input.messages,
          options: kind === "primary" ? { maxTokens: outputLimit(model.limit, input.inputTokens, WINDOW_HEADROOM) } : kind === "compaction" ? { maxTokens: outputLimit(model.limit, input.inputTokens) } : {}
        },
        Object.fromEntries(Array.from(given, ([d, t]) => [t.name, d]))
      );
      const byName = new Map(tools.definitions.map((t) => [t.name, t]));
      const hooked = new Map(
        Object.entries(shaped.tools ?? {}).flatMap(([name, d]) => {
          const t = given.get(d) ?? byName.get(name);
          return t ? [[name, { ...t, description: d.description, inputSchema: d.input }]] : [];
        })
      );
      const entries = Object.entries(shaped.options);
      const generation = Object.fromEntries(entries.filter(([k]) => GENERATION_KEYS.has(k)));
      const providerOptions = Object.fromEntries(entries.filter(([k]) => !GENERATION_KEYS.has(k)));
      const affinity = get(session);
      const base = ai.request({
        model: model.model,
        http: {
          headers: {
            "x-opencode-session-id": session.id,
            ...session.parentID ? { "x-opencode-parent-session-id": session.parentID } : {},
            "x-session-affinity": affinity,
            "X-Session-Id": affinity,
            ...session.parentID ? { "x-parent-session-id": session.parentID } : {},
            "User-Agent": useragent(app),
            "x-opencode-project": session.projectID,
            "x-opencode-session": affinity,
            "x-opencode-client": app.name
          }
        },
        // TODO: Persist cache lineage so nested forks reuse the root session's cache key.
        affinity: /^ses_[0-9a-f]{64}$/.test(affinity) ? affinity.slice(4) : affinity,
        cache: model.cache?.ttl === void 0 ? void 0 : { ttl: model.cache.ttl },
        system: shaped.system,
        // Strip the stored metadata hooks could read, so it never reaches the provider.
        messages: boundImages(
          unsupportedParts(
            shaped.messages.map((message) => {
              const { metadata, ...rest } = message;
              return metadata === void 0 ? message : Message.make(rest);
            }),
            model.capabilities,
            model.model.provider
          )
        ),
        tools: Array.from(hooked, ([name, t]) => ({ ...t, name })),
        toolChoice: input.toolChoice,
        ...generation,
        providerOptions: Object.keys(providerOptions).length === 0 ? void 0 : providerOptions
      });
      const baseURL = base.model.route.endpoint.baseURL;
      const modelHook = yield* hooks.trigger("session", "model.request", {
        ...scope,
        baseURL,
        headers: { ...base.http?.headers }
      });
      const route = modelHook.baseURL !== void 0 && modelHook.baseURL !== baseURL ? base.model.route.with({ endpoint: { baseURL: modelHook.baseURL } }) : base.model.route;
      const request = {
        ...base,
        model: route === base.model.route ? base.model : LanguageModel.update(base.model, { route }),
        http: { ...base.http, headers: Object.keys(modelHook.headers).length === 0 ? void 0 : modelHook.headers }
      };
      const hasHttpHooks = (yield* hooks.has("session", "http.request", model.ref.providerID)) || (yield* hooks.has("session", "http.response", model.ref.providerID));
      const http = hasHttpHooks ? (req, handler) => gen(function* () {
        const request2 = yield* toWeb(req);
        const before = yield* hooks.trigger("session", "http.request", { ...scope, request: request2 });
        const sent = before.request === request2 ? setBody(fromWeb(request2), req.body) : before.request.body ? bodyUint8Array(
          fromWeb(before.request),
          new Uint8Array(yield* promise(() => before.request.clone().arrayBuffer())),
          before.request.headers.get("content-type") ?? void 0
        ) : fromWeb(before.request);
        const res = yield* handler(sent);
        const after = yield* hooks.trigger("session", "http.response", {
          ...scope,
          request: before.request,
          response: new Response(
            [204, 205, 304].includes(res.status) ? null : yield* toReadableStreamEffect(res.stream),
            { status: res.status, headers: res.headers }
          )
        });
        return fromWeb$1(sent, after.response);
      }) : void 0;
      const webSocket = input.webSocket === "session" && model.transport === "websocket" ? transport.bind(
        session.id,
        {
          handshake: (connect) => hooks.trigger("session", "experimental.ws.handshake", {
            ...scope,
            url: connect.url,
            headers: connect.headers
          }).pipe(map((event) => ({ url: event.url, headers: event.headers }))),
          send: (frame) => hooks.trigger("session", "experimental.ws.send", { ...scope, frame }).pipe(map((event) => event.frame)),
          receive: (frame) => hooks.trigger("session", "experimental.ws.receive", { ...scope, frame }).pipe(map((event) => event.frame))
        },
        model.chunkTimeout
      ) : void 0;
      return {
        event: shaped,
        request,
        options: { ...http ? { http } : {}, ...webSocket ? { webSocket } : {} },
        retry: (event) => hooks.trigger("session", "retry", event).pipe(asVoid),
        // Permission.assert and the question tool throw declines as defects so tools cannot
        // catch them and turn a "no" into model-visible output. Recover them here as failures,
        // including declines a tool rethrew and its wrapper attached to a Tool.Error, as Promise
        // plugin tools do.
        executeTool: (call) => tools.execute({ ...call, definitions: hooked }).pipe(
          catchCauseFilter(
            (cause) => {
              const decline = cause.reasons.map((r) => isDieReason(r) ? r.defect : isFailReason(r) ? r.error.error : void 0).find(
                (value) => value instanceof DeclinedError || value instanceof CancelledError
              );
              return decline ? succeed(decline) : fail(cause);
            },
            (decline) => fail$1(decline)
          )
        )
      };
    });
    const agentHook = (name, agent) => (draft, tools) => hooks.trigger("session", name, { ...draft, agent, tools });
    return Service.of({
      primary: (input) => prepare("primary", input, agentHook("context", input.agent)),
      compaction: (input) => prepare("compaction", input, agentHook("compaction", input.agent)),
      generate: (input) => prepare("generate", input, agentHook("generate", input.agent)),
      title: (input) => prepare("title", input, (draft) => hooks.trigger("session", "title", draft))
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});

export { Service, baseTranscript, boundImages, layer, node, outputLimit, unsupportedParts };
