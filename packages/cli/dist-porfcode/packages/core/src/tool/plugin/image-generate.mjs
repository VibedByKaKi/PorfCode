import * as ImageGenerateTool from "./image-generate.mjs";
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
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { create } from '../../../../schema/src/identifier.mjs';
import { Service as Service$3 } from '../../../../util/src/global.mjs';
import { toolFailure } from '../runtime.mjs';
import { Service as Service$4 } from '../../config.mjs';
import { observe } from '../../config/plugin/entry-observer.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$1 } from '../../environment/environment.mjs';
import { Service, always } from '../../file-access.mjs';
import { Service as Service$2 } from '../../generate.mjs';
import { Service as Service$5 } from '../../job.mjs';
import { detectMedia } from '../../mime.mjs';
import { Service as Service$7, Ref } from '../../model.mjs';
import { Service as Service$8, invocation, site } from '../../permission.mjs';
import { Service as Service$6 } from '../../session.mjs';
import { render } from '../../session/background-result.mjs';
import { ID } from '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import { collectBoundedResponseBody } from '../http-body.mjs';
import { seconds, minutes } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { Struct, optionalKey, String, Array as ArraySchema, isMinLength, isMaxLength } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, try as try_, gen, flatMap, timeoutOrElse, fail, mapError, catchTag, forkIn, map, void as void_, forkScoped, forEach, as, succeed, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { Scope } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { get } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { filterStatusOk } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const name = "generate_image";
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = seconds(30);
const GENERATE_TIMEOUT = minutes(30);
function notice(input) {
  return render(`kind="image" id="${input.id}" state="${input.state}"`, input.body);
}
const INPUT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const EXTENSIONS = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif"
};
const description = [
  "Generates a new image, or edits existing ones.",
  "Only call this when the user asks you to create or edit an image. If you think an image would help but the user didn't ask for one, ask them first instead of generating it.",
  "Images you pass are used as the source to edit, or as references for style and subject.",
  "Each call makes one image. For several images, call it once per image.",
  "It runs in the background: the call starts a job and returns right away, and you are notified automatically when the image is saved, with its path. Never poll, sleep, or check for the file while you wait.",
  "Don't repeat a request unless the user asks."
].join("\n");
const Input = Struct({
  prompt: String.check(isMinLength(1)).annotate({
    description: "What to create, or for edits, what to change. Be specific about subject, style, composition and any text that should appear in the image."
  }),
  images: optionalKey(
    ArraySchema(String.check(isMinLength(1))).check(isMinLength(1), isMaxLength(8))
  ).annotate({
    description: "Images to edit, or to use as references for style and subject when creating a new image, in order. Local file paths (relative to the session directory or absolute) or http(s) URLs."
  }),
  model: optionalKey(String).annotate({
    description: 'NEVER set this unless the user explicitly asks for a particular image model or variant. The value is written as "providerID/modelID", or "providerID/modelID#variant" to include a variant. Do not guess the ID: look it up with the models tool using type: "image", filtering to your own provider first.'
  }),
  path: optionalKey(String).annotate({
    description: "Where to save the image, relative to the session directory or absolute. The extension is replaced with the image's real format, and an existing file is overwritten. Defaults to a new file in the session's temp folder."
  })
});
const Output = String;
const Plugin = {
  id: "opencode.tool.image-generate",
  effect: fn("ImageGenerateTool.Plugin")(function* (ctx) {
    const access = yield* Service;
    const environment = yield* Service$1;
    const generate = yield* Service$2;
    const global$1 = yield* Service$3;
    const http = yield* HttpClient;
    const config = yield* Service$4;
    const jobs = yield* Service$5;
    const scope = yield* Scope;
    const sessions = yield* Service$6;
    const models = yield* Service$7;
    const permission = yield* Service$8;
    const resolveModel = fn("ImageGenerateTool.resolveModel")(function* (input, sessionID, images) {
      const available = yield* models.available(["image"]);
      if (!input) {
        const configured = configuredModel(yield* config.entries());
        const preferred = configured ? available.find((model3) => model3.providerID === configured.providerID && model3.id === configured.model) : void 0;
        const variantMissing = configured?.variant !== void 0 && preferred !== void 0 && !preferred.variants.some((variant) => variant.id === configured.variant);
        if (preferred && !variantMissing && (!images || acceptsImages(preferred)))
          return { model: preferred, variant: configured?.variant };
        const providerID = (yield* ctx.session.get({ sessionID })).model?.providerID;
        const model2 = defaultModel(available, { providerID, images });
        if (!model2)
          return yield* new ToolFailure({
            message: images ? "None of the available image models accept input images." : "No image model is available."
          });
        if (!configured) return { model: model2 };
        const ref2 = `${configured.providerID}/${configured.model}${configured.variant ? `#${configured.variant}` : ""}`;
        const reason = !preferred ? "isn't available" : variantMissing ? `has no variant "${configured.variant}"` : "doesn't accept input images";
        return { model: model2, note: ` ${ref2} ${reason}; used ${model2.providerID}/${model2.id}.` };
      }
      const ref = yield* try_({
        try: () => Ref.parse(input),
        catch: () => new ToolFailure({
          message: `Invalid model "${input}". Use "providerID/modelID" or "providerID/modelID#variant".`
        })
      });
      const model = available.find((model2) => model2.providerID === ref.providerID && model2.id === ref.id);
      if (model === void 0)
        return yield* new ToolFailure({
          message: `Model "${ref.providerID}/${ref.id}" is not an available image model. Use the models tool with type: "image" to see what is available.`
        });
      if (ref.variant !== void 0 && !model.variants.some((variant) => variant.id === ref.variant))
        return yield* new ToolFailure({
          message: model.variants.length === 0 ? `Model "${ref.providerID}/${ref.id}" has no variants. Omit the variant.` : `Variant "${ref.variant}" is not available for "${ref.providerID}/${ref.id}". Available: ${model.variants.map((variant) => variant.id).join(", ")}.`
        });
      if (images && !acceptsImages(model)) {
        const capable = available.filter(acceptsImages).slice(0, 3);
        return yield* new ToolFailure({
          message: capable.length === 0 ? `Model "${ref.providerID}/${ref.id}" does not accept input images, and no available image model does.` : `Model "${ref.providerID}/${ref.id}" does not accept input images. Image models that do: ${capable.map((model2) => `${model2.providerID}/${model2.id}`).join(", ")}.`
        });
      }
      return { model, variant: ref.variant };
    });
    const readImage = fn("ImageGenerateTool.readImage")(function* (source, context) {
      const bytes = /^https?:\/\//i.test(source) ? yield* gen(function* () {
        yield* permission.assert({
          action: "webfetch",
          resources: [source],
          save: site(source),
          metadata: { url: source },
          ...invocation(context)
        });
        return yield* gen(function* () {
          const response = yield* http.execute(get(source)).pipe(flatMap(filterStatusOk));
          return yield* collectBoundedResponseBody(
            response,
            MAX_INPUT_BYTES,
            () => new ToolFailure({ message: `${source} is larger than 20 MiB.` })
          );
        }).pipe(
          timeoutOrElse({
            duration: DOWNLOAD_TIMEOUT,
            orElse: () => fail(new ToolFailure({ message: `Timed out downloading ${source}.` }))
          }),
          mapError(toolFailure(`Unable to download ${source}`))
        );
      }) : yield* gen(function* () {
        const target = yield* access.authorizeRead(source, context);
        const info = yield* target.environment.files.stat(target.absolute).pipe(
          catchTag(
            "Environment.NotFound",
            () => new ToolFailure({ message: `File not found: ${source}` })
          )
        );
        if (info.size > MAX_INPUT_BYTES)
          return yield* new ToolFailure({ message: `${source} is larger than 20 MiB.` });
        return (yield* target.environment.files.read(target.absolute)).bytes;
      });
      const mime = detectMedia(bytes);
      if (!mime || !INPUT_TYPES.includes(mime))
        return yield* new ToolFailure({ message: `${source} is not a PNG, JPEG, WebP or GIF image.` });
      return { data: Buffer.from(bytes).toString("base64"), mime, name: path__default.basename(source) };
    });
    const notifyWhenDone = fn("ImageGenerateTool.notifyWhenDone")(
      function* (input) {
        const info = (yield* jobs.wait({ id: input.id })).info;
        if (!info || info.status === "running") return;
        yield* sessions.synthetic({
          id: input.notificationID,
          sessionID: input.sessionID,
          description: "Image generation",
          text: notice({
            id: input.id,
            state: info.status,
            body: info.status === "completed" ? info.output ?? "" : info.status === "error" ? info.error ?? `Image request failed for ${input.file}.` : `Image request for ${input.file} was cancelled.`
          }),
          metadata: { source: name, jobID: input.id, state: info.status, path: input.file }
        });
        yield* jobs.completeBackground(input.notificationID);
      },
      forkIn(scope, { startImmediately: true })
    );
    const loaded = yield* observe(config, ctx.event, ctx.tool.reload(), imageGenerate);
    const wanted = models.available(["image"]).pipe(map((available) => available.length > 0));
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
      if (!enabled || imageGenerate(loaded.entries) === false) return;
      editor.add({
        name,
        options: { codemode: true },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const resolved = yield* resolveModel(input.model, context.sessionID, input.images !== void 0);
          const model = resolved.model;
          const variant = resolved.variant;
          const ref = `${model.providerID}/${model.id}${variant ? `#${variant}` : ""}`;
          const target = input.path ? yield* access.resolve({ path: input.path, kind: "file" }) : void 0;
          const stem = target ? target.absolute.slice(0, target.absolute.length - path__default.extname(target.absolute).length) : path__default.join(global$1.tmp, "images", context.sessionID, `image_${create(false)}`);
          const files = target?.environment.files ?? environment.files;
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
          const images = input.images ? yield* forEach(input.images, (image) => readImage(image, context)) : void 0;
          const run = gen(function* () {
            const result = yield* generate.image({
              model: Ref.make({
                providerID: model.providerID,
                id: model.id,
                ...variant ? { variant } : {}
              }),
              prompt: input.prompt,
              n: 1,
              ...images ? { images } : {}
            }).pipe(
              timeoutOrElse({
                duration: GENERATE_TIMEOUT,
                orElse: () => fail(new Error("Image generation timed out after 30 minutes."))
              })
            );
            const image = result.images[0];
            if (!image) return yield* fail(new Error(`${ref} returned no image.`));
            const bytes = Buffer.from(image.data, "base64");
            const mime = detectMedia(bytes);
            const file = stem + (EXTENSIONS[mime ?? "image/png"] ?? ".png");
            if (target && file !== target.absolute) {
              const actual = yield* access.resolve({ path: file, kind: "file" });
              const replaces = yield* files.stat(file).pipe(
                as(true),
                catchTag("Environment.NotFound", () => succeed(false))
              );
              const request = {
                action: "edit",
                resources: [actual.resource],
                ...invocation(context)
              };
              yield* replaces ? permission.assert({ ...request, save: [always(actual)] }) : permission.assertNotDenied(request);
            }
            yield* files.write(file, bytes);
            return `Image request finished. Saved image: ${file} (${ref}).
Use the read tool on this path to view the image.`;
          }).pipe(
            // The job keeps this text, so a restart can still deliver the outcome.
            mapError((error) => new Error(`Image request failed for ${stem}: ${error.message}`))
          );
          const id = `image_${create(false)}`;
          const notificationID = ID.create();
          yield* jobs.start({
            id,
            notificationID,
            type: name,
            title: input.prompt,
            metadata: { sessionID: context.sessionID, path: stem, model: ref },
            recovery: { kind: "image", sessionID: context.sessionID, path: stem, model: ref },
            background: true,
            run
          });
          yield* notifyWhenDone({ sessionID: context.sessionID, id, notificationID, file: stem });
          return {
            output: [
              `Image job ${id} started in the background with ${ref}. It will be saved as ${stem} with the extension of its real format (.png, .jpg, .webp or .gif); the notice gives the exact path.${resolved.note ?? ""}`,
              "You will be notified automatically when it finishes or fails.",
              "DO NOT sleep, poll, check whether the file exists, or request the same image again while it runs.",
              "Work on other tasks, or briefly tell the user what you started and end your response."
            ].join("\n"),
            metadata: { path: stem, model: ref, jobID: id }
          };
        }).pipe(mapError(toolFailure("Unable to generate image")))
      });
    }).pipe(orDie);
  })
};
function defaultModel(available, input) {
  const candidates = input.images ? available.filter(acceptsImages) : available;
  return candidates.find((model) => model.providerID === input.providerID) ?? candidates[0];
}
function imageGenerate(entries) {
  return entries.findLast(
    (entry) => entry.type === "document" && entry.info.experimental?.image_generate !== void 0
  )?.info.experimental?.image_generate;
}
function configuredModel(entries) {
  const value = imageGenerate(entries);
  return typeof value === "object" ? value.model : void 0;
}
function acceptsImages(model) {
  return model.capabilities.input.some((item) => item.startsWith("image"));
}

export { Input, MAX_INPUT_BYTES, Output, Plugin, defaultModel, description, name, notice };
