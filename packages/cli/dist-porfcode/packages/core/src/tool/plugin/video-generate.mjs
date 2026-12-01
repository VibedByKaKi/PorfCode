import * as VideoGenerateTool from "./video-generate.mjs";
import path__default from 'path';
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import { VideoAspectRatio } from '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import { url, bytes, image } from '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { Service as Service$4 } from '../../../../util/src/global.mjs';
import { toolFailure } from '../runtime.mjs';
import { Service as Service$9 } from '../../config.mjs';
import { observe } from '../../config/plugin/entry-observer.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$1 } from '../../environment/environment.mjs';
import { Service, always } from '../../file-access.mjs';
import { Service as Service$3 } from '../../blob-store.mjs';
import { Service as Service$5 } from '../../job.mjs';
import { Service as Service$7, Ref } from '../../model.mjs';
import { Service as Service$8, invocation, site } from '../../permission.mjs';
import { Service as Service$6 } from '../../session.mjs';
import { render } from '../../session/background-result.mjs';
import { ID } from '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import { videoPath, Service as Service$2 } from '../../video-generation.mjs';
import { fnUntraced, gen, fail, forEach, mapError, ignore, forkIn, fn, try as try_, catchTag, map, flatMap, void as void_, forkScoped, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { String, isMinLength, Struct, optionalKey, Boolean, Int, isGreaterThan, Array as ArraySchema, is } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Scope } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { detectMediaType } from '../../../../ai/src/utils/media-type.mjs';

const name = "generate_video";
const MAX_INPUT_BYTES = 100 * 1024 * 1024;
const URL_TYPES = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  flac: "audio/flac"
};
const description = [
  "Generates a video from a prompt, optionally starting or ending on given images and guided by reference images, videos or audio.",
  "Only call this when the user asks for a video: videos are slow and expensive.",
  "It runs in the background, and you are notified with every saved file when it finishes. Never poll, sleep, or check for the file while you wait."
].join("\n");
const source = String.check(isMinLength(1));
const Input = Struct({
  prompt: String.check(isMinLength(1)).annotate({
    description: "What happens in the video. Describe the subject, action, camera movement, style and, when sound is on, any dialogue or sound."
  }),
  start: optionalKey(source).annotate({
    description: "Image the video starts on exactly. A local file path (relative to the session directory or absolute) or an http(s) URL."
  }),
  end: optionalKey(source).annotate({
    description: "Image the video ends on exactly. A local file path or an http(s) URL."
  }),
  references: optionalKey(ArraySchema(source).check(isMinLength(1))).annotate({
    description: "Images, videos or audio that guide the subject, style, motion or voice without being shown as-is. Local file paths or http(s) URLs."
  }),
  duration: optionalKey(Int.check(isGreaterThan(0))).annotate({
    description: "Length in seconds."
  }),
  aspect: optionalKey(String).annotate({
    description: 'Aspect ratio as "width:height", such as "16:9" or "9:16", or "auto" to follow the start image.'
  }),
  resolution: optionalKey(String).annotate({
    description: 'Output resolution, such as "480p", "720p", "1080p" or "4k".'
  }),
  sound: optionalKey(Boolean).annotate({
    description: "Whether the video has generated sound. Unset uses the model's default."
  }),
  model: optionalKey(String).annotate({
    description: 'NEVER set this unless the user explicitly asks for a particular video model. The value is written as "providerID/modelID". Do not guess the ID: look it up with the models tool using type: "video", filtering to your own provider first.'
  }),
  path: optionalKey(String).annotate({
    description: "Where to save the video, relative to the session directory or absolute, usually ending in .mp4. An existing file is overwritten. Further videos from the same job go next to it with -1, -2, … before the extension. Defaults to a new file in the session's temp folder."
  })
});
const Output = String;
function notice(input) {
  return render(`kind="video" id="${input.id}" state="${input.state}"`, input.body);
}
const track = fnUntraced(function* (input) {
  const run = gen(function* () {
    const job = yield* input.videos.wait(input.videoID);
    if (job.status === "error") return yield* fail(new Error(job.error));
    const files = yield* forEach(
      job.blobs,
      (blob, index) => gen(function* () {
        const file = videoPath(input.path, index);
        const content = yield* input.blobs.content(blob.id);
        yield* input.files.write(file, new Uint8Array());
        yield* content.pipe(runForEach((chunk) => input.files.append(file, chunk)));
        return file;
      })
    );
    return files.length === 1 ? `Video request finished. Saved video: ${files[0]}.` : `Video request finished. Saved ${files.length} videos: ${files.join(", ")}.`;
  }).pipe(
    // The job keeps this text, so a restart can still deliver the outcome.
    mapError((error) => new Error(`Video request failed for ${input.path}: ${error.message}`))
  );
  yield* input.jobs.start({
    id: input.videoID,
    notificationID: input.notificationID,
    type: name,
    title: input.title ?? input.path,
    metadata: { sessionID: input.sessionID, path: input.path },
    recovery: { kind: "video", sessionID: input.sessionID, path: input.path, videoID: input.videoID },
    background: true,
    run,
    cancel: input.videos.cancel(input.videoID).pipe(ignore)
  });
  yield* gen(function* () {
    const info = (yield* input.jobs.wait({ id: input.videoID })).info;
    if (!info || info.status === "running") return;
    yield* input.sessions.synthetic({
      id: input.notificationID,
      sessionID: input.sessionID,
      description: "Video generation",
      text: notice({
        id: input.videoID,
        state: info.status,
        body: info.status === "completed" ? info.output ?? "" : info.status === "error" ? info.error ?? `Video request failed for ${input.path}.` : `Video request for ${input.path} was cancelled.`
      }),
      metadata: { source: name, jobID: input.videoID, state: info.status, path: input.path }
    });
    yield* input.jobs.completeBackground(input.notificationID);
  }).pipe(forkIn(input.scope, { startImmediately: true }));
});
const Plugin = {
  id: "opencode.tool.video-generate",
  effect: fn("VideoGenerateTool.Plugin")(function* (ctx) {
    const access = yield* Service;
    const environment = yield* Service$1;
    const videos = yield* Service$2;
    const blobs = yield* Service$3;
    const global$1 = yield* Service$4;
    const jobs = yield* Service$5;
    const scope = yield* Scope;
    const sessions = yield* Service$6;
    const models = yield* Service$7;
    const permission = yield* Service$8;
    const config = yield* Service$9;
    const resolveModel = fn("VideoGenerateTool.resolveModel")(function* (input, sessionID) {
      const available = yield* models.available(["video"]);
      if (!input) {
        const configured = configuredModel(yield* config.entries());
        const providerID = (yield* ctx.session.get({ sessionID })).model?.providerID;
        const model2 = (configured && available.find((model3) => model3.providerID === configured.providerID && model3.id === configured.model)) ?? available.find((model3) => model3.providerID === providerID) ?? available[0];
        if (!model2) return yield* new ToolFailure({ message: "No video model is available." });
        return model2;
      }
      const ref = yield* try_({
        try: () => Ref.parse(input),
        catch: () => new ToolFailure({ message: `Invalid model "${input}". Use "providerID/modelID".` })
      });
      const model = available.find((model2) => model2.providerID === ref.providerID && model2.id === ref.id);
      if (model === void 0)
        return yield* new ToolFailure({
          message: `Model "${ref.providerID}/${ref.id}" is not an available video model. Use the models tool with type: "video" to see what is available.`
        });
      return model;
    });
    const readMedia = fn("VideoGenerateTool.readMedia")(function* (value, context, kinds) {
      const asset = /^https?:\/\//i.test(value) ? yield* gen(function* () {
        yield* permission.assert({
          action: "webfetch",
          resources: [value],
          save: site(value),
          metadata: { url: value },
          ...invocation(context)
        });
        return url(value, { mediaType: urlType(value) });
      }) : yield* gen(function* () {
        const target = yield* access.authorizeRead(value, context);
        const info = yield* target.environment.files.stat(target.absolute).pipe(
          catchTag("Environment.NotFound", () => new ToolFailure({ message: `File not found: ${value}` }))
        );
        if (info.size > MAX_INPUT_BYTES)
          return yield* new ToolFailure({ message: `${value} is larger than 100 MiB.` });
        const bytes$1 = (yield* target.environment.files.read(target.absolute)).bytes;
        const mime = detectMediaType(bytes$1);
        if (mime === void 0)
          return yield* new ToolFailure({ message: `${value} is not a supported image, video or audio file.` });
        return bytes(bytes$1, mime);
      });
      if (asset.kind !== "other" && !kinds.includes(asset.kind))
        return yield* new ToolFailure({
          message: `${value} must be ${kinds.join(", ").replace(/, (\w+)$/, " or $1")}.`
        });
      return asset;
    });
    const readFrame = (value, context) => readMedia(value, context, ["image"]).pipe(
      flatMap(
        (asset) => try_({
          try: () => image(asset),
          catch: () => new ToolFailure({ message: `${value} must be image.` })
        })
      )
    );
    const loaded = yield* observe(config, ctx.event, ctx.tool.reload(), videoGenerate);
    const wanted = models.available(["video"]).pipe(map((available) => available.length > 0));
    let enabled = false;
    const refresh = wanted.pipe(
      flatMap((next) => {
        if (next === enabled) return void_;
        enabled = next;
        return ctx.tool.reload();
      })
    );
    yield* ctx.event.subscribe({ types: ["model.updated"] }).pipe(
      runForEach(() => refresh),
      forkScoped({ startImmediately: true })
    );
    enabled = yield* wanted;
    yield* ctx.tool.transform((editor) => {
      if (!enabled || videoGenerate(loaded.entries) === false) return;
      editor.add({
        name,
        options: { codemode: true },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const model = yield* resolveModel(input.model, context.sessionID);
          const ref = `${model.providerID}/${model.id}`;
          if (input.aspect !== void 0 && !is(VideoAspectRatio)(input.aspect))
            return yield* new ToolFailure({
              message: `Invalid aspect "${input.aspect}". Use "width:height", such as "16:9", or "auto".`
            });
          const aspect = input.aspect;
          const target = input.path ? yield* access.resolve({ path: input.path, kind: "file" }) : void 0;
          yield* permission.assert({
            action: name,
            resources: [ref],
            save: ["*"],
            metadata: { ...input, model: ref },
            ...invocation(context)
          });
          if (target) {
            yield* access.authorizeExternal([target], context);
            yield* permission.assert({
              action: "edit",
              resources: [target.resource],
              save: [always(target)],
              ...invocation(context)
            });
          }
          const start = input.start ? yield* readFrame(input.start, context) : void 0;
          const end = input.end ? yield* readFrame(input.end, context) : void 0;
          const references = input.references ? yield* forEach(
            input.references,
            (reference) => readMedia(reference, context, ["image", "video", "audio"])
          ) : void 0;
          const started = yield* videos.start(
            {
              model: Ref.make({ providerID: model.providerID, id: model.id }),
              prompt: input.prompt,
              start,
              end,
              references,
              duration: input.duration,
              aspect,
              resolution: input.resolution,
              sound: input.sound
            },
            {
              location: (yield* sessions.get(context.sessionID)).location,
              sessionID: context.sessionID,
              ...target ? { name: path__default.basename(target.absolute) } : {}
            }
          );
          const id = started.id;
          const file = target?.absolute ?? path__default.join(global$1.tmp, "videos", context.sessionID, `${id}.mp4`);
          yield* track({
            jobs,
            sessions,
            videos,
            blobs,
            files: target?.environment.files ?? environment.files,
            scope,
            notificationID: ID.create(),
            sessionID: context.sessionID,
            videoID: id,
            path: file,
            title: input.prompt
          });
          return {
            output: [
              // The model is named only when the tool picked it.
              `Video job ${id} started in the background${input.model ? "" : ` with ${ref}`}. It will be saved to ${file}; if the model returns more than one video, the others are saved next to it with -1, -2, … added to the name.`,
              "You will be notified automatically when it finishes or fails. Videos usually take a few minutes.",
              "DO NOT sleep, poll, check whether the file exists, or request the same video again while it runs.",
              "Work on other tasks, or briefly tell the user what you started and end your response."
            ].join("\n"),
            metadata: { path: file, model: ref, jobID: id }
          };
        }).pipe(mapError(toolFailure("Unable to generate video")))
      });
    }).pipe(orDie);
  })
};
function videoGenerate(entries) {
  return entries.findLast(
    (entry) => entry.type === "document" && entry.info.experimental?.video_generate !== void 0
  )?.info.experimental?.video_generate;
}
function configuredModel(entries) {
  const value = videoGenerate(entries);
  return typeof value === "object" ? value.model : void 0;
}
function urlType(url) {
  const extension = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase();
  return extension === void 0 ? void 0 : URL_TYPES[extension];
}

export { Input, MAX_INPUT_BYTES, Output, Plugin, description, name, notice, track };
