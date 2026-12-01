import * as AI from "./ai.mjs";
import { make as make$1 } from './decision-client.mjs';
import { make } from './embedding-client.mjs';
import { make as make$3 } from './image-client.mjs';
import { operations } from './media-client.mjs';
import { LLMClient } from './route/client.mjs';
import { fetchLayer } from './route/executor.mjs';
import { make as make$2 } from './video-client.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect, mergeAll, provideMerge } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from './route/executor-service.mjs';

class Service extends Service$1()("@opencode/AI") {
}
const layer = effect(
  Service,
  gen(function* () {
    const executor = yield* Service$2;
    return Service.of({
      image: make$3(executor.execute),
      video: make$2(executor.execute),
      speech: operations(executor.execute, {
        modality: "speech",
        responseEvents: (response) => [
          ...response.timestamps === void 0 ? [] : [{ type: "timestamps", items: response.timestamps }],
          {
            type: "finish",
            audio: response.audio,
            usage: response.usage,
            providerMetadata: response.providerMetadata
          }
        ]
      }),
      transcription: operations(
        executor.execute,
        {
          modality: "transcription",
          responseEvents: (response) => [{ type: "finish", ...response }]
        }
      ),
      decision: make$1(executor.execute),
      embedding: make(executor.execute)
    });
  })
);
const layerWith = (executor) => mergeAll(layer, LLMClient.layer).pipe(provideMerge(executor));
layerWith(fetchLayer);

export { Service, layer, layerWith };
