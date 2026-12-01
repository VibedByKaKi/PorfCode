import * as IdentityPlugin from "./identity.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { SystemPart } from '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { define } from '../../../plugin/src/effect/plugin.mjs';
import '../../../schema/src/model.mjs';
import { resolveModel } from './optimize.mjs';
import { fn, gen, catch as catch_, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function identity(model) {
  return [
    "# Your Model",
    `- Name: ${model.name}`,
    `- Provider ID: ${model.ref.providerID}`,
    `- Model ID: ${model.ref.id}`
  ].join("\n");
}
const Plugin = define({
  id: "opencode.prompt.identity",
  effect: fn("IdentityPlugin")(function* (ctx) {
    const hook = (event) => gen(function* () {
      const model = yield* resolveModel(ctx, event);
      event.system.splice(1, 0, SystemPart.make(identity({ name: model.name, ref: event.model })));
    }).pipe(catch_(() => void_));
    yield* ctx.session.hook("context", hook);
    yield* ctx.session.hook("compaction", hook);
    yield* ctx.session.hook("generate", hook);
  })
});

export { Plugin, identity };
