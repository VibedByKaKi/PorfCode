import * as SimulationNetwork from "./network.mjs";
import { HttpClientError, TransportError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import '../../../protocol/src/simulation.mjs';
import '../../../protocol/src/simulation/terminal.mjs';
import '../../../protocol/src/simulation/image.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { map, fn, gen, fail, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, make as make$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { make as make$1, update, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { fromWeb } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientResponse.mjs';

function json(method, url, body) {
  return {
    match: (request, requestUrl) => {
      if (request.method !== method) return void 0;
      if (requestUrl.origin + requestUrl.pathname !== url) return void 0;
      return sync(
        () => fromWeb(
          request,
          new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } })
        )
      );
    }
  };
}
const make = fn("SimulationNetwork.make")(function* (routes = []) {
  const log = yield* make$1([]);
  const client = make$2(
    (request, url) => gen(function* () {
      let matched;
      for (const route of routes) {
        matched = route.match(request, url);
        if (matched) break;
      }
      const entry = {
        time: yield* currentTimeMillis,
        method: request.method,
        url: url.toString(),
        matched: matched !== void 0
      };
      yield* update(log, (entries) => [...entries, entry].slice(-1e3));
      if (matched) return yield* matched;
      return yield* fail(
        new HttpClientError({
          reason: new TransportError({
            request,
            description: `Simulation denied unregistered network destination: ${request.method} ${url}`
          })
        })
      );
    })
  );
  return { client, log: () => get(log) };
});
const layer = (routes = []) => effect(HttpClient, make(routes).pipe(map((run) => run.client)));

export { json, layer, make };
