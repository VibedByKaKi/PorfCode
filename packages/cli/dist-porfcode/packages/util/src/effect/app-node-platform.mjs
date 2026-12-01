import * as LayerNodePlatform from "./app-node-platform.mjs";
import { layer } from '../../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeFileSystem.mjs';
import { layer as layer$1 } from '../../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodePath.mjs';
import { makeGlobalNode } from './app-node.mjs';
import { FileSystem } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { Path } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Path.mjs';
import { Fetch, layer as layer$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { HttpClient, transformResponse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, provide, provideService } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const filesystem = makeGlobalNode({ service: FileSystem, layer: layer, deps: [] });
const path = makeGlobalNode({ service: Path, layer: layer$1, deps: [] });
const fetchLayer = (fetch) => effect(
  Fetch,
  gen(function* () {
    return fetch ? fetch : yield* Fetch;
  })
);
const httpFetch = makeGlobalNode({ service: Fetch, layer: fetchLayer(), deps: [] });
const httpClient = makeGlobalNode({
  service: HttpClient,
  layer: effect(
    HttpClient,
    gen(function* () {
      const fetch = yield* Fetch;
      const client = yield* HttpClient.pipe(provide(layer$2));
      return transformResponse(client, provideService(Fetch, fetch));
    })
  ),
  deps: [httpFetch]
});

export { fetchLayer, filesystem, httpClient, httpFetch, path };
