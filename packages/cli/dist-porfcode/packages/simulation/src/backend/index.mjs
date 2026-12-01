import * as Simulation from "./index.mjs";
import '../../../util/src/effect/layer-node.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpClient } from '../../../util/src/effect/app-node-platform.mjs';
import { node } from '../../../core/src/plugin/sdk.mjs';
import { resolve } from '../manifest.mjs';
import { layer, make, json } from './network.mjs';
import { route } from './openai.mjs';
import { Service, layerDrive } from './simulated-provider.mjs';
import { fn, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { String, withDefault } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Config.mjs';
import { effect, provide, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { HttpClient } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';

const simulationReplacements = fn("Simulation.replacements")(
  function* (app) {
    const models = json("GET", "https://models.opencode.ai/experimental/v2.0/api.json", {});
    const drive = yield* String("OPENCODE_DRIVE").pipe(withDefault(void 0));
    if (!drive) return [httpClient.replace(layer([models]))];
    const manifest = yield* resolve();
    const networkLayer = effect(
      HttpClient,
      gen(function* () {
        const provider = yield* Service;
        const network = yield* make([route(provider), models]);
        return network.client;
      })
    ).pipe(
      provide(
        layerDrive({
          endpoint: manifest.endpoints.backend,
          version: app.version
        })
      ),
      // The platform HTTP contract is infallible; a failed driver installation aborts startup.
      orDie
    );
    const networkNode = makeGlobalNode({
      service: HttpClient,
      layer: networkLayer,
      deps: [node]
    });
    return [httpClient.replace(networkNode)];
  }
);

export { index as Simulation, simulationReplacements };
