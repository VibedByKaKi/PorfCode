import * as ResponsesCompaction from "./responses-compaction.mjs";
import '../../schema/ids.mjs';
import { mergeJsonRecords } from '../../schema/options.mjs';
import { Message, CompactionPart } from '../../schema/messages.mjs';
import { CompactionResponse } from '../../schema/events.mjs';
import { AIError, InvalidProviderOutputError } from '../../schema/errors.mjs';
import { stripEffortUpdates } from '../../effort-updates.mjs';
import { foldToolUpdates } from '../../tool-updates.mjs';
import { render, path } from '../../route/endpoint.mjs';
import { withTimeout, withTls, withFetch } from '../../route/executor.mjs';
import { jsonRequestParts } from '../../route/transport/http.mjs';
import '../../route/transport/websocket.mjs';
import { lowerConversation, lowerGeneration, mapUsage, metadataKey, coreFields, OpenResponsesUsage, CompactionItem, OpenResponsesReasoningItem, OpenResponsesInputImage, MessagePhase, OpenResponsesInputText, OpenResponsesOutputText, OpenResponsesInputFile } from '../open-responses.mjs';
import { validateWith, jsonPostEffect, optionalNull, JsonObject } from '../shared.mjs';
import { parseDataUrl, url, base64 } from '../../media.mjs';
import { fn, mapError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, encodeSync, fromJsonString, Struct, String, optional, Array as ArraySchema, Unknown, StructWithRest, Union, isMinLength, Literal, Never } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { responseText, responseHttp } from '../../route/executor-service.mjs';

const Body = Struct({
  model: String,
  input: ArraySchema(Unknown),
  instructions: optionalNull(String),
  previous_response_id: optionalNull(String),
  service_tier: optionalNull(String),
  reasoning: optional(JsonObject),
  text: optional(JsonObject),
  include: coreFields.include,
  parallel_tool_calls: coreFields.parallel_tool_calls,
  tools: optional(ArraySchema(JsonObject)),
  prompt_cache_key: optionalNull(String),
  prompt_cache_retention: optionalNull(String),
  prompt_cache_options: optionalNull(
    Struct({ mode: optional(String), ttl: optional(String) })
  )
});
const Text = Union([OpenResponsesInputText, OpenResponsesOutputText]);
const File = Union([
  Struct({
    ...OpenResponsesInputFile.fields,
    file_url: String,
    file_data: optional(Never)
  }),
  Struct({
    ...OpenResponsesInputFile.fields,
    file_data: String,
    file_url: optional(Never)
  })
]);
const MessageFields = {
  type: Literal("message"),
  id: optional(String),
  status: optional(String),
  phase: optional(MessagePhase)
};
const Response = Struct({
  object: Literal("response.compaction"),
  output: ArraySchema(
    Union([
      CompactionItem,
      OpenResponsesReasoningItem,
      Struct({
        ...MessageFields,
        role: Literal("user"),
        content: ArraySchema(Union([Text, OpenResponsesInputImage, File])).check(
          isMinLength(1)
        )
      }),
      Struct({
        ...MessageFields,
        role: Literal("assistant"),
        content: ArraySchema(Text).check(isMinLength(1))
      }),
      // The system prompt sent as a developer message, echoed back; the next request leads with its own.
      Struct({ ...MessageFields, role: Literal("developer"), content: Unknown })
    ])
  ),
  usage: optional(StructWithRest(OpenResponsesUsage, [JsonObject]))
});
const make = (adapter, lowerTools) => fn("ResponsesCompaction.execute")(function* (request, executor, options) {
  const route = request.model.route;
  const folded = foldToolUpdates(stripEffortUpdates(request));
  const native = yield* lowerConversation(folded, adapter);
  const generation = lowerGeneration(request);
  const tools = folded.tools.length === 0 ? void 0 : yield* lowerTools(folded);
  const body = yield* validateWith(decodeUnknownEffect(Body))(
    mergeJsonRecords(
      {
        ...native,
        service_tier: generation.service_tier,
        reasoning: generation.reasoning,
        text: generation.text,
        include: generation.include,
        parallel_tool_calls: generation.parallel_tool_calls,
        tools,
        prompt_cache_key: generation.prompt_cache_key
      },
      request.http?.body
    )
  );
  const url = render(route.endpoint, { request, body: native });
  url.pathname = `${url.pathname.replace(/\/$/, "")}/compact`;
  const parts = yield* jsonRequestParts({
    request: {
      ...request,
      http: request.http === void 0 ? void 0 : { ...request.http, body: void 0 }
    },
    body,
    endpoint: path(url.toString()),
    auth: route.auth,
    encodeBody: encodeSync(fromJsonString(Body))
  });
  const post = yield* jsonPostEffect({
    url: parts.url,
    body: parts.bodyText,
    headers: parts.headers,
    encoding: request.http?.encoding
  });
  const response = yield* withTimeout(
    withTls(executor.execute, request.http?.tls),
    request.http?.timeout
  )(post, withFetch(request.http?.fetch, options?.http));
  const text = yield* responseText(response);
  const invalid = (message, cause) => new AIError({
    reason: new InvalidProviderOutputError({
      route: route.id,
      message,
      body: text,
      cause,
      http: responseHttp(response)
    })
  });
  const result = yield* decodeUnknownEffect(fromJsonString(Response))(text).pipe(
    mapError((cause) => invalid("Invalid compaction response", cause))
  );
  if (!result.output.some((item) => item.type === "compaction"))
    return yield* invalid("Compaction response did not contain a checkpoint");
  return new CompactionResponse({
    replacement: result.output.filter((item) => item.type !== "message" || item.role !== "developer").map((item) => toMessage(item, request.model)),
    usage: mapUsage(result.usage, metadataKey(request.model))
  });
});
function toMessage(item, model) {
  if (item.type === "compaction")
    return Message.assistant(
      CompactionPart.make({ provider: model.provider, id: item.id ?? void 0, encrypted: item.encrypted_content })
    );
  const key = metadataKey(model);
  if (item.type === "reasoning") {
    const summary = item.summary.length ? item.summary : [{ text: "" }];
    return Message.assistant(
      summary.map((part) => ({
        type: "reasoning",
        text: part.text,
        providerMetadata: { [key]: { itemId: item.id, reasoningEncryptedContent: item.encrypted_content } }
      }))
    );
  }
  return Message.make({
    role: item.role,
    providerMetadata: { [key]: { itemId: item.id, type: item.type, status: item.status, phase: item.phase } },
    content: item.content.map((part) => {
      if (part.type === "input_text" || part.type === "output_text") return { type: "text", text: part.text };
      if (part.type === "input_image")
        return {
          type: "media",
          media: replayMedia(part.image_url, "image/*"),
          providerMetadata: part.detail === void 0 ? void 0 : { [key]: { detail: part.detail } }
        };
      return {
        type: "media",
        media: replayMedia(part.file_url === void 0 ? part.file_data : part.file_url, "application/octet-stream"),
        filename: part.filename,
        providerMetadata: part.detail === void 0 ? void 0 : { [key]: { detail: part.detail } }
      };
    })
  });
}
const replayMedia = (value, fallbackType) => parseDataUrl(value) ?? (/^https?:\/\//.test(value) ? url(value, { mediaType: fallbackType }) : base64(value, fallbackType));

export { make };
