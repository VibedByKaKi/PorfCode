import * as GoogleDecisions from "./google-decisions.mjs";
import { DecisionResponse, DecisionUsage } from '../decision.mjs';
import { make, protocol as protocol$1 } from '../route/decision.mjs';
import { path } from '../route/endpoint.mjs';
import { identity } from '../route/media-protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError } from '../schema/errors.mjs';
import { encodeJson } from '../utils/json.mjs';
import { totalTokens, validateWith, knownString, invalidRequest, JsonObject } from './shared.mjs';
import { SystemOne } from './system-one.mjs';
import { refID } from './utils/media-input.mjs';
import { fn, forEach, succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, Record, String, StructWithRest, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = "google-decisions";
const NAME = "Google Decisions";
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const Options = Struct({
  /** Token budget for every image and video input; `ultra_high` applies to images only. */
  mediaResolution: optional(knownString())
});
const Usage = StructWithRest(
  Struct({
    total_input_tokens: optional(Number),
    total_output_tokens: optional(Number),
    total_tokens: optional(Number)
  }),
  [JsonObject]
);
const Response = Struct({
  answers: Record(String, SystemOne.Answer),
  usage: optional(Usage)
});
const decodeOptions = validateWith(decodeUnknownEffect(Options));
const fromRequest = fn("GoogleDecisions.fromRequest")(function* (request) {
  const options = yield* decodeOptions(request.providerOptions ?? {});
  const { mediaResolution: _, ...native } = request.providerOptions ?? {};
  return {
    ...mergeJsonRecords(native, request.http?.body),
    model: request.model.id,
    input: separateText(
      yield* forEach(request.input, (part) => inputPart(request, part, options.mediaResolution))
    ),
    questions: {
      ...yield* SystemOne.encodeQuestions(request.questions),
      // Google names System One's predicate criteria `true_description` and `false_description`.
      ...Object.fromEntries(
        request.questions.flatMap(
          (question) => question.type === "predicate" && question.criteria !== void 0 ? [
            [
              question.name,
              {
                type: "noul",
                instructions: question.instructions,
                criteria: {
                  ...question.criteria.true === void 0 ? {} : { true_description: question.criteria.true },
                  ...question.criteria.false === void 0 ? {} : { false_description: question.criteria.false }
                }
              }
            ]
          ] : []
        )
      )
    }
  };
});
const inputPart = (request, part, resolution) => {
  if (part.type === "text") return succeed({ type: "text", text: part.text });
  if (part.type === "json") return succeed({ type: "text", text: encodeJson(part.value) });
  return mediaPart(request, part.media, resolution);
};
const separateText = (blocks) => blocks.map(
  (block, index) => block.type === "text" && blocks[index - 1]?.type === "text" ? { ...block, text: `
${block.text}` } : block
);
const mediaPart = (request, asset, resolution) => {
  const type = asset.kind === "image" || asset.kind === "audio" || asset.kind === "video" ? asset.kind : asset.mediaType.toLowerCase() === "application/pdf" ? "document" : void 0;
  if (type === void 0)
    return fail(
      new AIError({
        reason: new UnsupportedOperationError({
          operation: "decision.media",
          provider: request.model.provider,
          route: request.model.route.id,
          message: `${NAME} takes images, audio, video and PDFs; got ${asset.mediaType}`
        })
      })
    );
  const block = {
    type,
    mime_type: asset.mediaType.toLowerCase(),
    // `ultra_high` is image-only, so video keeps Google's default for it.
    ...resolution !== void 0 && (type === "image" || type === "video" && resolution !== "ultra_high") ? { resolution } : {}
  };
  const inline = asset.inline();
  if (inline) return succeed({ ...block, data: inline.base64 });
  if (asset.source.type === "url" && /^https:\/\//i.test(asset.source.url) && asset.headers === void 0)
    return succeed({ ...block, uri: asset.source.url });
  const file = refID(asset, ProviderID.make("google"));
  if (file !== void 0) return succeed({ ...block, uri: file });
  return fail(
    invalidRequest(
      `${NAME} accepts inline media, public HTTPS URLs and Google Files API URIs; materialize ${asset.source.type} media first`
    )
  );
};
const decodeDocument = identity({ id: ID, name: NAME, provider: "google" }).decodeJson(Response);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  body: { from: fromRequest },
  response: {
    decode: fn("GoogleDecisions.decodeResponse")(function* (response, context) {
      const output = yield* decodeDocument(response);
      const data = output.value;
      const answers = data.answers;
      const names = context.request.questions.map((question) => question.name);
      if (Object.keys(answers).length !== names.length || !names.every((name) => Object.hasOwn(answers, name)))
        return yield* output.invalid(`${NAME} answers do not match the requested questions`);
      return new DecisionResponse({
        answers: context.request.questions.map((question) => SystemOne.toAnswer(question, answers[question.name])),
        usage: data.usage === void 0 ? void 0 : new DecisionUsage({
          inputTokens: data.usage.total_input_tokens,
          outputTokens: data.usage.total_output_tokens,
          totalTokens: totalTokens(
            data.usage.total_input_tokens,
            data.usage.total_output_tokens,
            data.usage.total_tokens
          )
        }),
        providerMetadata: data.usage === void 0 ? void 0 : { [context.providerMetadataKey]: { usage: data.usage } }
      });
    })
  }
});
const route = make({
  id: ID,
  provider: "google",
  protocol,
  endpoint: path("/decisions", { baseURL: DEFAULT_BASE_URL })
});

export { DEFAULT_BASE_URL, protocol, route };
