import * as LayerNodePlatform from "./app-node-platform.mjs";
import { LLMClient } from '../../../ai/src/route/client.mjs';
import { layer } from '../../../ai/src/route/executor.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/route/transport/websocket.mjs';
import '../../../ai/src/provider-error.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { httpClient } from '../../../util/src/effect/app-node-platform.mjs';
import { sender } from './client-tls/client-tls.node.mjs';
import { WebSocketConstructor } from './websocket-constructor.mjs';
import { WebSocketConstructor as WebSocketConstructor$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';
import { Service, CurrentTls } from '../../../ai/src/route/executor-service.mjs';
import { provide, effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, provideService, serviceOption, provide as provide$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, transformResponse, transform, execute } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { RequestInit, layer as layer$1, Fetch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { HttpClientError, TransportError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const withoutBunTimeout = effect(
  HttpClient,
  gen(function* () {
    const client = yield* HttpClient;
    return transformResponse(
      client,
      provideService(RequestInit, { timeout: false })
    );
  })
);
const withClientCertificate = effect(
  HttpClient,
  gen(function* () {
    const client = yield* HttpClient;
    return transform(
      client,
      (effect, request) => gen(function* () {
        const tls = yield* CurrentTls;
        if (!tls || !request.url.startsWith("https:")) return yield* effect;
        const sender$1 = sender(tls);
        if (!sender$1)
          return yield* new HttpClientError({
            reason: new TransportError({
              request,
              description: "Client certificates aren't supported on this runtime"
            })
          });
        const init = getOrElse(yield* serviceOption(RequestInit), () => ({}));
        return yield* execute(request).pipe(
          provide$1(layer$1),
          provideService(Fetch, sender$1.fetch),
          provideService(RequestInit, {
            ...init,
            ...sender$1.init,
            // A followed redirect keeps the TLS options, so it would present the certificate to whatever host the
            // server names.
            redirect: init.redirect === "manual" ? "manual" : "error"
          })
        );
      })
    );
  })
);
const requestExecutor = makeGlobalNode({
  service: Service,
  layer: layer.pipe(provide(withoutBunTimeout), provide(withClientCertificate)),
  deps: [httpClient]
});
const llmClient = makeGlobalNode({ service: LLMClient.Service, layer: LLMClient.layer, deps: [requestExecutor] });
const webSocketConstructor = makeGlobalNode({
  service: WebSocketConstructor$1,
  layer: WebSocketConstructor.layer,
  deps: []
});

export { llmClient, requestExecutor, webSocketConstructor };
