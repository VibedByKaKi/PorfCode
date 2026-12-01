import * as SessionRunnerModel from "./model.mjs";
import { makeLocationNode } from '../../../../util/src/effect/app-node.mjs';
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import '../../../../ai/src/schema/errors.mjs';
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
import { Ref, ID } from '../../../../schema/src/model.mjs';
import { ID as ID$1 } from '../../../../schema/src/provider.mjs';
import { node as node$2, Service as Service$2 } from '../../agent.mjs';
import { node as node$1, Service as Service$1 } from '../../model-resolver.mjs';
import { node as node$3, Service as Service$3 } from '../../plugin/hooks.mjs';
import { ID as ID$2 } from '../../../../schema/src/session.mjs';
import { effect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$4 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class ModelNotSelectedError extends TaggedError()(
  "SessionRunnerModel.ModelNotSelectedError",
  { sessionID: ID$2 }
) {
  get message() {
    return `No model is available for session ${this.sessionID}`;
  }
}
class ModelUnavailableError extends TaggedError()(
  "SessionRunnerModel.ModelUnavailableError",
  { providerID: ID$1, modelID: ID }
) {
  get message() {
    if (this.providerID === "azure-cognitive-services")
      return `Model unavailable: ${this.providerID}/${this.modelID}. This provider has been deprecated; use azure/${this.modelID} instead.`;
    if (this.providerID === "google-vertex-anthropic")
      return `Model unavailable: ${this.providerID}/${this.modelID}. This provider has been deprecated; use google-vertex/${this.modelID} instead.`;
    return `Model unavailable: ${this.providerID}/${this.modelID}`;
  }
}
class Service extends Service$4()("@opencode/SessionRunnerModel") {
}
const layer = effect(
  Service,
  gen(function* () {
    const resolver = yield* Service$1;
    const agents = yield* Service$2;
    const hooks = yield* Service$3;
    const select = fn("SessionRunnerModel.select")(function* (session, available) {
      const find = (ref) => available().pipe(
        map((models) => models.find((model) => model.providerID === ref.providerID && model.id === ref.id))
      );
      if (session.model) {
        const info2 = yield* find(session.model);
        if (info2) return { info: info2, variant: session.model.variant };
        return yield* new ModelUnavailableError({ providerID: session.model.providerID, modelID: session.model.id });
      }
      const agent = (yield* agents.select(session.agent)).info?.model;
      const preferred = agent && (yield* find(agent));
      if (preferred) return { info: preferred, variant: agent.variant };
      const info = yield* resolver.fallback();
      if (info) return { info, variant: void 0 };
      return yield* new ModelNotSelectedError({ sessionID: session.id });
    });
    return Service.of({
      select,
      resolve: fn("SessionRunnerModel.resolve")(function* (session, available, request) {
        const selected = yield* select(session, available);
        const ref = Ref.make({
          providerID: selected.info.providerID,
          id: selected.info.id,
          ...selected.variant === void 0 ? {} : { variant: selected.variant }
        });
        const model = (yield* hooks.trigger("session", "experimental.model.resolve", {
          sessionID: session.id,
          agent: request.agent,
          kind: request.kind,
          model: ref
        })).model;
        if (model.providerID === ref.providerID && model.id === ref.id && model.variant === ref.variant)
          return yield* resolver.resolveModel(selected.info, selected.variant);
        const resolved2 = model.providerID === ref.providerID ? yield* resolver.resolve(model) : void 0;
        if (resolved2) return resolved2;
        return yield* new ModelUnavailableError({ providerID: model.providerID, modelID: model.id });
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});

export { ModelNotSelectedError, ModelUnavailableError, Service, node };
