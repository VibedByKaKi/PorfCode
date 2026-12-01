import { DecisionResponse, DecisionUsage } from '../decision.mjs';
import { make, protocol as protocol$1 } from '../route/decision.mjs';
import { path } from '../route/endpoint.mjs';
import { identity } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError } from '../schema/errors.mjs';
import { encodeJson } from '../utils/json.mjs';
import { totalTokens, invalidRequest, requireInlineMedia, JsonObject } from './shared.mjs';
import { flatMap, map, fail, succeed, fn, forEach, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String as String$1, optional, Record, Unknown, Union, Literal, Number as Number$1, toTaggedUnion, StructWithRest, isBetween } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const DEFAULT_BASE_URL = "https://api.typesafe.ai/v1";
const Probability = Number$1.check(isBetween({ minimum: 0, maximum: 1 }));
const Answer = Union([
  Struct({ type: Literal("noul"), noul: Probability }),
  Struct({
    type: Literal("choice"),
    choice: String$1,
    probabilities: Record(String$1, Probability),
    confidence: Probability
  }),
  Struct({
    type: Literal("score"),
    score: Number$1,
    probabilities: Record(String$1, Probability),
    confidence: Probability
  }),
  // OpenRouter's and OpenCode Zen's answer for a question the upstream model declined.
  Struct({ type: Literal("refusal"), message: optional(String$1) })
]).pipe(toTaggedUnion("type"));
const NativeUsage = StructWithRest(
  Struct({
    input_tokens: optional(Number$1),
    output_tokens: optional(Number$1),
    cost: optional(Number$1)
  }),
  [JsonObject]
);
const Response = Struct({
  model: String$1,
  answers: Record(String$1, Answer),
  usage: optional(NativeUsage),
  id: optional(String$1),
  provider: optional(String$1),
  provider_metadata: optional(Record(String$1, Record(String$1, Unknown)))
});
const ID = "system-one";
const NAME = "System One";
const encodeBody = fn("SystemOne.encodeBody")(function* (request, fallback) {
  const questions = yield* encodeQuestions(request.questions);
  const placed = yield* placeMedia(request, request.model.compatibility?.mediaInput ?? fallback);
  return { ...mergeJsonRecords(request.providerOptions, request.http?.body), ...placed, questions };
});
const encodeQuestions = (questions) => forEach(questions, (question) => {
  if (question.type === "predicate")
    return succeed([
      question.name,
      {
        type: "noul",
        instructions: question.instructions,
        ...question.criteria === void 0 ? {} : { criteria: question.criteria }
      }
    ]);
  if (question.type === "score")
    return succeed([
      question.name,
      {
        type: "score",
        instructions: question.instructions,
        criteria: question.levels.map(
          (level) => level.description === void 0 ? level.label : `${level.label}: ${level.description}`
        )
      }
    ]);
  const keys = question.choices.map((choice) => String(choice.value));
  if (new Set(keys).size !== keys.length)
    return fail(
      invalidRequest(
        `Decision choice options are sent as string keys; "${question.name}" has a boolean and a string with the same text`
      )
    );
  return succeed([
    question.name,
    {
      type: "choice",
      instructions: question.instructions,
      criteria: Object.fromEntries(
        question.choices.map((choice) => [String(choice.value), choice.description ?? null])
      )
    }
  ]);
}).pipe(map(Object.fromEntries));
const placeMedia = fnUntraced(function* (request, mediaInput) {
  const parts = request.input;
  const unsupported = (asset, accepted) => new AIError({
    reason: new UnsupportedOperationError({
      operation: "decision.media",
      provider: request.model.provider,
      route: request.model.route.id,
      message: `${NAME} takes ${accepted} here; got ${asset.mediaType}`
    })
  });
  const media = parts.flatMap((part) => part.type === "media" ? [part.media] : []);
  if (media.length === 0) return { state: state(parts.map(plain)) };
  if (mediaInput === "state")
    return { state: yield* forEach(parts, (part) => stateItem(part, unsupported, true)) };
  if (mediaInput === "state.messages")
    return {
      state: {
        messages: [
          {
            role: "user",
            content: yield* forEach(
              parts,
              (part) => part.type === "media" ? stateItem(part, unsupported, false) : succeed({ type: "text", text: part.type === "text" ? part.text : encodeJson(part.value) })
            )
          }
        ]
      }
    };
  if (mediaInput === "root") {
    const lists = { image: "images", audio: "audio", video: "videos" };
    const unplaced2 = media.find((asset) => !Object.hasOwn(lists, asset.kind));
    if (unplaced2 !== void 0) return yield* unsupported(unplaced2, "images, audio and video");
    const inline2 = yield* forEach(media, (asset) => requireInlineMedia(NAME, asset));
    const fields = Object.fromEntries(
      Object.entries(lists).flatMap(([kind, field]) => {
        const items2 = inline2.filter((_, index) => media[index].kind === kind).map((item) => item.dataUrl);
        return items2.length === 0 ? [] : [[field, items2]];
      })
    );
    return { state: state(parts.filter((part) => part.type !== "media").map(plain)), ...fields };
  }
  const unplaced = media.find((asset) => asset.kind !== "image");
  if (unplaced !== void 0) return yield* unsupported(unplaced, "images");
  const inline = yield* forEach(media, (asset) => requireInlineMedia(NAME, asset));
  const reference = (index) => `<image-${index + 1}>`;
  const items = parts.reduce(
    (acc, part) => part.type === "media" ? { next: acc.next + 1, values: [...acc.values, reference(acc.next)] } : { next: acc.next, values: [...acc.values, plain(part)] },
    { next: 0, values: [] }
  ).values;
  return {
    state: items,
    assets: Object.fromEntries(
      inline.map((item, index) => [
        reference(index),
        { type: "image", format: item.mime.slice("image/".length), data_base64: item.base64 }
      ])
    )
  };
});
const state = (items) => items.length === 1 ? items[0] : items;
const plain = (part) => {
  if (part.type === "text") return part.text;
  if (part.type === "json") return part.value;
  return void 0;
};
const stateItem = (part, unsupported, files) => {
  if (part.type !== "media") return succeed(plain(part));
  const asset = part.media;
  if (!files && asset.kind !== "image" && asset.kind !== "audio" && asset.kind !== "video")
    return fail(unsupported(asset, "images, audio and video"));
  return requireInlineMedia(NAME, asset).pipe(
    map((inline) => {
      if (asset.kind === "image") return { type: "image_url", image_url: { url: inline.dataUrl } };
      if (asset.kind === "video") return { type: "video_url", video_url: { url: inline.dataUrl } };
      if (asset.kind === "audio") {
        const format = inline.mime.slice("audio/".length).toLowerCase();
        return { type: "input_audio", input_audio: { data: inline.base64, format: audioFormats[format] ?? format } };
      }
      return {
        type: "file",
        file: { file_data: inline.dataUrl, ...part.filename === void 0 ? {} : { filename: part.filename } }
      };
    })
  );
};
const audioFormats = {
  "x-wav": "wav",
  wave: "wav",
  "vnd.wave": "wav",
  "x-m4a": "m4a",
  "x-aiff": "aiff",
  "x-flac": "flac"
};
const toResponse = (data, request, providerMetadataKey, invalid) => {
  const names = request.questions.map((question) => question.name);
  if (Object.keys(data.answers).length !== names.length || !names.every((name) => Object.hasOwn(data.answers, name)))
    return fail(invalid("System One answers do not match the requested questions"));
  return succeed(
    new DecisionResponse({
      answers: request.questions.map((question) => toAnswer(question, data.answers[question.name])),
      usage: data.usage === void 0 ? void 0 : new DecisionUsage({
        inputTokens: data.usage.input_tokens,
        outputTokens: data.usage.output_tokens,
        totalTokens: totalTokens(data.usage.input_tokens, data.usage.output_tokens, void 0),
        cost: data.usage.cost
      }),
      providerMetadata: {
        [providerMetadataKey]: {
          model: data.model,
          ...data.usage === void 0 ? {} : { usage: data.usage },
          ...data.id === void 0 ? {} : { responseId: data.id },
          ...data.provider === void 0 ? {} : { provider: data.provider },
          ...data.provider_metadata?.[providerMetadataKey]
        }
      }
    })
  );
};
const toAnswer = (question, answer) => {
  if (answer.type === "refusal")
    return {
      name: question.name,
      type: "error",
      reason: "refusal",
      ...answer.message === void 0 ? {} : { message: answer.message }
    };
  if (answer.type === "noul") return { name: question.name, type: "predicate", probability: answer.noul };
  if (answer.type === "choice") {
    const choices = question.type === "choice" ? question.choices : [];
    const value = (key) => choices.find((choice) => String(choice.value) === key)?.value ?? key;
    const rank = (key) => {
      const index = choices.findIndex((choice) => String(choice.value) === key);
      return index === -1 ? choices.length : index;
    };
    return {
      name: question.name,
      type: "choice",
      choice: value(answer.choice),
      probabilities: Object.entries(answer.probabilities).toSorted(([a], [b]) => rank(a) - rank(b)).map(([key, probability]) => ({ value: value(key), probability })),
      confidence: answer.confidence
    };
  }
  const levels = question.type === "score" ? question.levels : [];
  return {
    name: question.name,
    type: "score",
    score: answer.score,
    probabilities: Object.entries(answer.probabilities).map(([key, probability]) => ({ value: Number(key), label: levels[Number(key)]?.label ?? key, probability })).toSorted((a, b) => a.value - b.value),
    confidence: answer.confidence
  };
};
const decodeDocument = identity({ id: ID, name: NAME, provider: "typesafe-ai" }).decodeJson(Response);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  inlineMedia: true,
  body: {
    from: (request) => encodeBody(request, "assets").pipe(map((body) => ({ ...body, model: request.model.id })))
  },
  response: {
    decode: (response, context) => decodeDocument(response).pipe(
      flatMap(
        (output) => toResponse(output.value, context.request, context.providerMetadataKey, output.invalid)
      )
    )
  }
});
const route = make({
  id: ID,
  provider: "typesafe-ai",
  protocol,
  endpoint: path("/systemone", { baseURL: DEFAULT_BASE_URL })
});
const SystemOne = {
  Answer,
  Response,
  encodeBody,
  encodeQuestions,
  toAnswer,
  toResponse,
  protocol,
  route
};

export { DEFAULT_BASE_URL, Response, SystemOne, encodeBody, protocol, route, toResponse };
