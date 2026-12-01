import * as GeminiGenerateContent from "./gemini-generate-content.mjs";
import { ref } from '../../media.mjs';
import { sse, document } from '../../route/framing.mjs';
import { ProviderID } from '../../schema/ids.mjs';
import '../../schema/options.mjs';
import '../../schema/messages.mjs';
import { tokenUsage } from '../../schema/events.mjs';
import { AIError, ContentPolicyError } from '../../schema/errors.mjs';
import { requireInlineMedia, toolFileMedia, knownString, totalTokens } from '../shared.mjs';
import { refID } from './media-input.mjs';
import { succeed, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, Number, String, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const PROVIDER = ProviderID.make("google");
const SafetySetting = Struct({
  category: knownString(),
  threshold: knownString()
});
const UsageMetadata = Struct({
  promptTokenCount: optional(Number),
  candidatesTokenCount: optional(Number),
  totalTokenCount: optional(Number)
});
const chunk = (part) => Struct({
  candidates: optional(
    ArraySchema(
      Struct({
        content: optional(Struct({ parts: optional(ArraySchema(part)) })),
        finishReason: optional(String)
      })
    )
  ),
  promptFeedback: optional(
    Struct({
      blockReason: optional(String),
      blockReasonMessage: optional(String)
    })
  ),
  usageMetadata: optional(UsageMetadata),
  modelVersion: optional(String),
  responseId: optional(String)
});
const track = (state, chunk2) => ({
  ...state,
  usage: chunk2.usageMetadata ?? state.usage,
  finishReason: chunk2.candidates?.[0]?.finishReason ?? state.finishReason,
  modelVersion: chunk2.modelVersion ?? state.modelVersion,
  responseId: chunk2.responseId ?? state.responseId
});
const blocked = (name, chunk2, frame) => {
  const feedback = chunk2.promptFeedback;
  if (feedback?.blockReason === void 0) return void 0;
  return new AIError({
    reason: new ContentPolicyError({
      message: `${name} blocked the request (${feedback.blockReason})${feedback.blockReasonMessage === void 0 ? "" : `: ${feedback.blockReasonMessage}`}`,
      body: frame
    })
  });
};
const CONTENT_FILTER_REASONS = /* @__PURE__ */ new Set([
  "IMAGE_SAFETY",
  "RECITATION",
  "SAFETY",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "MODEL_ARMOR",
  "IMAGE_PROHIBITED_CONTENT",
  "IMAGE_RECITATION",
  "LANGUAGE"
]);
const contentFiltered = (finishReason) => finishReason !== void 0 && CONTENT_FILTER_REASONS.has(finishReason);
const withheld = (name, chunk2, frame) => {
  const finishReason = chunk2.candidates?.[0]?.finishReason;
  if (!contentFiltered(finishReason)) return void 0;
  return new AIError({
    reason: new ContentPolicyError({ message: `${name} withheld its output (${finishReason})`, body: frame })
  });
};
const usage = (usage2) => usage2 === void 0 ? void 0 : tokenUsage({
  input: usage2.promptTokenCount,
  output: usage2.candidatesTokenCount,
  total: totalTokens(usage2.promptTokenCount, usage2.candidatesTokenCount, usage2.totalTokenCount),
  details: { google: usage2 }
});
const providerMetadata = (state) => ({
  google: { finishReason: state.finishReason, modelVersion: state.modelVersion, responseId: state.responseId }
});
const path = (model, mode) => mode === "stream" ? `/models/${model}:streamGenerateContent?alt=sse` : `/models/${model}:generateContent`;
const frames = (bytes, mode) => mode === "stream" ? sse.frame(bytes) : document.frame(bytes);
const toolMedia = (item) => item.mime.startsWith("video/") && item.uri.startsWith("gs://") ? ref(PROVIDER, item.uri, item.mime) : toolFileMedia(item).media;
const mediaPart = (route, asset) => {
  const fileUri = asset.kind === "video" && asset.source.type === "url" && /^https?:\/\//i.test(asset.source.url) ? asset.source.url : refID(asset, PROVIDER);
  if (fileUri !== void 0) return succeed({ fileData: { mimeType: asset.mediaType, fileUri } });
  return requireInlineMedia(route, asset).pipe(
    map((media) => ({ inlineData: { mimeType: media.mime, data: media.base64 } }))
  );
};

export { SafetySetting, blocked, chunk, contentFiltered, frames, mediaPart, path, providerMetadata, toolMedia, track, usage, withheld };
