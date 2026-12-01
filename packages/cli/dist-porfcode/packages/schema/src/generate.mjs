import * as Generate from "./generate.mjs";
import { Info } from './blob-store.mjs';
import { descending } from './identifier.mjs';
import { Ref } from './model.mjs';
import { USD } from './money.mjs';
import { Base64 } from './prompt.mjs';
import { statics, optional, PositiveInt } from './schema.mjs';
import { String, isPattern, brand, annotate, Struct, Array as ArraySchema, Boolean, Literal, Union, isMinLength, Literals, TemplateLiteral, Number, Record, Unknown, Finite, Json, Int, isBetween } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const description = (text) => ({ description: text });
const File = Struct({
  data: Base64,
  mime: String,
  name: String.pipe(optional)
}).annotate({ identifier: "Generate.File" });
const ImageFile = Struct({
  ...File.fields,
  mime: String.check(isPattern(/^image\//iu))
}).annotate({ identifier: "Generate.ImageFile" });
const Usage = Struct({
  input: Finite.pipe(optional),
  output: Finite.pipe(optional)
}).annotate({ identifier: "Generate.Usage", description: "Token counts, when the provider reports them" });
const Native = Record(String, Unknown).annotate({
  identifier: "Generate.Native",
  description: "Provider-specific data the shared fields do not cover"
});
const ImageAspect = TemplateLiteral([Number, ":", Number]).check(isPattern(/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/)).annotate({ identifier: "Generate.ImageAspect", description: "Aspect ratio as width:height, for example 16:9" });
const ImageResolution = Union([
  Literals(["1K", "2K", "4K"]),
  String
]).annotate({
  identifier: "Generate.ImageResolution",
  description: "Size tier such as 1K, 2K or 4K; 1K is about as many pixels as 1024x1024 at the requested aspect"
});
const ImageRequest = Struct({
  model: Ref,
  prompt: String,
  images: ArraySchema(File).pipe(optional).annotate(description("Edit sources or style and subject references, in order")),
  n: PositiveInt.pipe(optional).annotate(description("Number of images to generate; defaults to 1")),
  aspect: ImageAspect.pipe(optional),
  resolution: ImageResolution.pipe(optional)
}).annotate({ identifier: "Generate.ImageRequest" });
const ImageOutput = Struct({
  type: Literal("image"),
  ...File.fields
}).annotate({ identifier: "Generate.ImageOutput" });
const ImageResult = Struct({
  images: ArraySchema(ImageOutput),
  cost: USD.pipe(optional),
  tokens: Usage.pipe(optional),
  native: Native.pipe(optional)
}).annotate({ identifier: "Generate.ImageResult" });
const VideoID = String.check(isPattern(/^video_[0-9a-f]{12}[0-9A-Za-z]{14}$/u)).pipe(
  brand("Generate.VideoID"),
  annotate({ identifier: "Generate.VideoID" }),
  statics((schema) => ({
    create: () => schema.make("video_" + descending())
  }))
);
const VideoAspect = Union([ImageAspect, Literal("auto")]).annotate({
  identifier: "Generate.VideoAspect",
  description: "Aspect ratio as width:height, or auto to follow the start image"
});
const VideoResolution = Union([
  Literals(["480p", "720p", "1080p", "4k"]),
  String
]).annotate({ identifier: "Generate.VideoResolution" });
const VideoRequest = Struct({
  model: Ref,
  prompt: String,
  start: ImageFile.pipe(optional).annotate(description("Image the video starts on exactly")),
  end: ImageFile.pipe(optional).annotate(description("Image the video ends on exactly")),
  references: ArraySchema(File).pipe(optional).annotate(description("Images, videos or audio that guide the subject or style without pinning a frame")),
  duration: PositiveInt.pipe(optional).annotate(description("Length in seconds")),
  aspect: VideoAspect.pipe(optional),
  resolution: VideoResolution.pipe(optional),
  sound: Boolean.pipe(optional).annotate(
    description("Whether the video has a generated soundtrack; unset leaves the model's default")
  )
}).annotate({ identifier: "Generate.VideoRequest" });
const VideoErrorReason = Literals(["failed", "cancelled", "expired", "unknown"]).annotate({
  identifier: "Generate.VideoErrorReason",
  description: "failed: the provider failed the job. cancelled: the provider cancelled it. expired: the provider expired it. unknown: the provider gave no result in time"
});
const VideoRunning = Struct({
  id: VideoID,
  status: Literal("running")
}).annotate({ identifier: "Generate.VideoRunning" });
const VideoCompleted = Struct({
  id: VideoID,
  status: Literal("completed"),
  blobs: ArraySchema(Info).annotate(
    description("The finished videos, usually one. Read each with GET /api/experimental/blob/:blobID/content")
  )
}).annotate({ identifier: "Generate.VideoCompleted" });
const VideoError = Struct({
  id: VideoID,
  status: Literal("error"),
  error: String,
  reason: VideoErrorReason
}).annotate({ identifier: "Generate.VideoError" });
const VideoJob = Union([VideoRunning, VideoCompleted, VideoError]).annotate({
  identifier: "Generate.VideoJob"
});
const DecisionTextPart = Struct({ type: Literal("text"), text: String }).annotate({
  identifier: "Generate.DecisionTextPart"
});
const DecisionJsonPart = Struct({ type: Literal("json"), value: Json }).annotate({
  identifier: "Generate.DecisionJsonPart"
});
const DecisionFilePart = Struct({
  type: Literal("file"),
  ...File.fields
}).annotate({ identifier: "Generate.DecisionFilePart" });
const DecisionPart = Union([DecisionTextPart, DecisionJsonPart, DecisionFilePart]).annotate({
  identifier: "Generate.DecisionPart"
});
const ChoiceValue = Union([String, Boolean]).annotate({
  identifier: "Generate.ChoiceValue",
  description: 'Choice values are typed: true and "true" are different values'
});
const QuestionName = String.annotate(description("Unique within the request; echoed on the matching answer"));
const PredicateQuestion = Struct({
  type: Literal("predicate"),
  name: QuestionName,
  instructions: String,
  criteria: Struct({ true: String.pipe(optional), false: String.pipe(optional) }).pipe(optional).annotate(description("What counts as true and as false, for statements the instructions alone leave ambiguous"))
}).annotate({ identifier: "Generate.PredicateQuestion", description: "The probability that a statement is true" });
const ChoiceQuestion = Struct({
  type: Literal("choice"),
  name: QuestionName,
  instructions: String,
  choices: ArraySchema(Struct({ value: ChoiceValue, description: String.pipe(optional) })).check(
    isMinLength(1)
  )
}).annotate({ identifier: "Generate.ChoiceQuestion", description: "Pick one value from a fixed set" });
const ScoreQuestion = Struct({
  type: Literal("score"),
  name: QuestionName,
  instructions: String,
  levels: ArraySchema(Struct({ label: String, description: String.pipe(optional) })).check(
    isMinLength(1)
  )
}).annotate({ identifier: "Generate.ScoreQuestion", description: "Place the input on ordered levels, lowest first" });
const DecisionQuestion = Union([PredicateQuestion, ChoiceQuestion, ScoreQuestion]).annotate({
  identifier: "Generate.DecisionQuestion"
});
const DecisionRequest = Struct({
  model: Ref,
  input: ArraySchema(DecisionPart).annotate(description("The evidence every question is asked about, in order")),
  questions: ArraySchema(DecisionQuestion).check(isMinLength(1)).annotate(description("Question names must be unique; duplicates fail with InvalidRequestError"))
}).annotate({ identifier: "Generate.DecisionRequest" });
const Probability = Finite.check(isBetween({ minimum: 0, maximum: 1 }));
const PredicateAnswer = Struct({
  type: Literal("predicate"),
  name: String,
  probability: Probability
}).annotate({ identifier: "Generate.PredicateAnswer" });
const ChoiceAnswer = Struct({
  type: Literal("choice"),
  name: String,
  choice: ChoiceValue,
  probabilities: ArraySchema(Struct({ value: ChoiceValue, probability: Probability })),
  confidence: Probability
}).annotate({ identifier: "Generate.ChoiceAnswer" });
const ScoreAnswer = Struct({
  type: Literal("score"),
  name: String,
  score: Finite.annotate(description("Probability-weighted level index, so it can fall between levels")),
  probabilities: ArraySchema(Struct({ value: Int, label: String, probability: Probability })),
  confidence: Probability
}).annotate({ identifier: "Generate.ScoreAnswer" });
const ErrorAnswer = Struct({
  type: Literal("error"),
  name: String,
  reason: String.annotate(description("Why the question has no answer, for example refusal")),
  message: String.pipe(optional)
}).annotate({
  identifier: "Generate.ErrorAnswer",
  description: "This one question has no answer; the other answers still came back"
});
const DecisionAnswer = Union([PredicateAnswer, ChoiceAnswer, ScoreAnswer, ErrorAnswer]).annotate({
  identifier: "Generate.DecisionAnswer"
});
const DecisionResult = Struct({
  answers: ArraySchema(DecisionAnswer).annotate(description("One answer per question, in question order")),
  cost: USD.pipe(optional),
  tokens: Usage.pipe(optional),
  native: Native.pipe(optional)
}).annotate({ identifier: "Generate.DecisionResult" });

export { ChoiceAnswer, ChoiceQuestion, ChoiceValue, DecisionAnswer, DecisionFilePart, DecisionJsonPart, DecisionPart, DecisionQuestion, DecisionRequest, DecisionResult, DecisionTextPart, ErrorAnswer, File, ImageAspect, ImageFile, ImageOutput, ImageRequest, ImageResolution, ImageResult, Native, PredicateAnswer, PredicateQuestion, ScoreAnswer, ScoreQuestion, Usage, VideoAspect, VideoCompleted, VideoError, VideoErrorReason, VideoID, VideoJob, VideoRequest, VideoResolution, VideoRunning };
