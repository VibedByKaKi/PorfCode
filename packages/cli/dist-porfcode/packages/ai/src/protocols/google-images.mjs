import { ImageModel, ImageResponse } from '../image.mjs';
import { inline, identity, json } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { totalTokens } from './shared.mjs';
import { mediaPart, contentFiltered } from './utils/gemini-generate-content.mjs';
import { decodedAsset } from './utils/media-input.mjs';
import { StructWithRest, Record, Unknown, String, Struct, optional, Number, Array as ArraySchema, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "google-images", name: "Google Images", provider: "google" });
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const GoogleUsage = StructWithRest(
  Struct({
    cachedContentTokenCount: optional(Number),
    thoughtsTokenCount: optional(Number),
    promptTokenCount: optional(Number),
    candidatesTokenCount: optional(Number),
    totalTokenCount: optional(Number),
    promptTokensDetails: optional(Unknown),
    candidatesTokensDetails: optional(Unknown)
  }),
  [Record(String, Unknown)]
);
const GoogleImageResponse = Struct({
  candidates: optional(
    ArraySchema(
      Struct({
        index: optional(Number),
        content: optional(
          Struct({
            parts: ArraySchema(
              Struct({
                text: optional(String),
                thought: optional(Boolean),
                thoughtSignature: optional(String),
                inlineData: optional(
                  Struct({
                    mimeType: String,
                    data: String
                  })
                )
              })
            )
          })
        ),
        finishReason: optional(String),
        finishMessage: optional(String),
        safetyRatings: optional(Unknown),
        citationMetadata: optional(Unknown),
        groundingMetadata: optional(Unknown)
      })
    )
  ),
  usageMetadata: optional(GoogleUsage),
  modelVersion: optional(String),
  responseId: optional(String),
  promptFeedback: optional(Unknown)
});
const generationConfig = (request) => {
  const { thinkingLevel, includeThoughts, ...native } = request.providerOptions ?? {};
  const imageSize = request.resolution?.toUpperCase() === "0.5K" ? "512" : request.resolution?.toUpperCase();
  const imageConfig = { aspectRatio: request.aspect, imageSize };
  const thinkingConfig = { thinkingLevel, includeThoughts };
  return mergeJsonRecords(
    {
      responseModalities: ["IMAGE"],
      imageConfig: Object.values(imageConfig).some((value) => value !== void 0) ? imageConfig : void 0,
      thinkingConfig: Object.values(thinkingConfig).some((value) => value !== void 0) ? thinkingConfig : void 0
    },
    native
  ) ?? { responseModalities: ["IMAGE"] };
};
const fromRequest = fn("GoogleImages.fromRequest")(function* (request) {
  if (request.n !== void 0 && request.n > 1)
    return yield* route.unsupported(
      "media.n",
      `${route.name} generates one image per request; call it once per image instead of n=${request.n}`
    );
  const parts = yield* forEach(
    request.images ?? [],
    (image) => mediaPart(route.name, image)
  );
  return json(
    mergeJsonRecords(
      {
        contents: [{ role: "user", parts: [{ text: request.prompt }, ...parts] }],
        generationConfig: generationConfig(request)
      },
      request.http?.body
    ) ?? {}
  );
});
const decodeDocument = route.decodeJson(GoogleImageResponse);
const decodeResponse = fn("GoogleImages.decodeResponse")(function* (response) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  const candidates = decoded.candidates ?? [];
  const candidateMetadata = candidates.map((candidate, candidateIndex) => ({
    index: candidate.index ?? candidateIndex,
    finishReason: candidate.finishReason,
    finishMessage: candidate.finishMessage,
    safetyRatings: candidate.safetyRatings,
    citationMetadata: candidate.citationMetadata,
    groundingMetadata: candidate.groundingMetadata,
    parts: (candidate.content?.parts ?? []).map(
      (part) => part.inlineData === void 0 ? { type: "text", text: part.text, thought: part.thought, thoughtSignature: part.thoughtSignature } : {
        type: "inlineData",
        mediaType: part.inlineData.mimeType,
        thought: part.thought,
        thoughtSignature: part.thoughtSignature
      }
    )
  }));
  const encoded = candidates.flatMap(
    (candidate, candidateIndex) => (candidate.content?.parts ?? []).flatMap(
      (part, partIndex) => part.inlineData === void 0 || part.thought === true ? [] : [
        {
          candidate,
          candidateIndex,
          partIndex,
          inlineData: part.inlineData,
          thoughtSignature: part.thoughtSignature
        }
      ]
    )
  );
  const images = yield* forEach(
    encoded,
    (item) => decodedAsset(
      output.invalid,
      `${route.name} candidate ${item.candidateIndex} part ${item.partIndex}`,
      item.inlineData.data,
      item.inlineData.mimeType,
      {
        providerMetadata: {
          google: {
            candidateIndex: item.candidate.index ?? item.candidateIndex,
            partIndex: item.partIndex,
            finishReason: item.candidate.finishReason,
            safetyRatings: item.candidate.safetyRatings,
            citationMetadata: item.candidate.citationMetadata,
            groundingMetadata: item.candidate.groundingMetadata,
            thoughtSignature: item.thoughtSignature
          }
        }
      }
    )
  );
  if (images.length === 0) {
    const finishReasons = candidates.flatMap(
      (candidate) => candidate.finishReason === void 0 ? [] : [candidate.finishReason]
    );
    if (finishReasons.some(contentFiltered))
      return yield* output.contentPolicy(
        `${route.name} withheld its images (finish reasons: ${finishReasons.join(", ")})`
      );
    return yield* output.invalid(
      `${route.name} returned no final images${finishReasons.length === 0 ? "" : ` (finish reasons: ${finishReasons.join(", ")})`}; inspect body for prompt feedback and candidate details`
    );
  }
  const usage = decoded.usageMetadata;
  const outputTokens = usage?.candidatesTokenCount === void 0 ? void 0 : usage.candidatesTokenCount + (usage.thoughtsTokenCount ?? 0);
  return new ImageResponse({
    images,
    usage: usage === void 0 ? void 0 : tokenUsage({
      input: usage.promptTokenCount,
      output: outputTokens,
      total: totalTokens(usage.promptTokenCount, outputTokens, usage.totalTokenCount),
      details: {
        reasoningTokens: usage.thoughtsTokenCount,
        cacheReadInputTokens: usage.cachedContentTokenCount,
        google: usage
      }
    }),
    providerMetadata: {
      google: {
        modelVersion: decoded.modelVersion,
        responseId: decoded.responseId,
        promptFeedback: decoded.promptFeedback,
        candidates: candidateMetadata
      }
    }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute(
  {
    protocol,
    baseURL: DEFAULT_BASE_URL,
    path: ({ request }) => `/models/${request.model.id}:generateContent`
  },
  input
);
const GoogleImages = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, GoogleImages, model, protocol };
