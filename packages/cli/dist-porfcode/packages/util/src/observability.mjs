import * as Observability from "./observability.mjs";
import { filesystem } from './effect/app-node-platform.mjs';
import { make, compile } from './effect/layer-node.mjs';
import { loggers, minimumLogLevel } from './observability/logging.mjs';
import { loggers as loggers$1, tracingLayer } from './observability/otlp.mjs';
import { Struct, optional, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { suspend, provide, orDie, merge, succeed, unwrap, catchCause } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { layer as layer$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Logger.mjs';
import { MinimumLogLevel } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/References.mjs';
import { gen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { layerJson } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/observability/OtlpSerialization.mjs';
import { layer as layer$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/FetchHttpClient.mjs';
import { layerFlusher } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/observability/OtlpExporter.mjs';

Struct({
  endpoint: optional(String),
  headers: optional(String),
  client: optional(String),
  version: optional(String),
  channel: optional(String)
});
function layer(options = {
  endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  headers: process.env.OTEL_EXPORTER_OTLP_HEADERS
}) {
  const app = {
    client: options.client ?? "opencode",
    version: options.version ?? "unknown",
    channel: options.channel ?? "local"
  };
  const local = layer$1(loggers(app.channel === "local", app.channel), { mergeWithExisting: false }).pipe(
    provide(compile(filesystem)),
    orDie,
    merge(succeed(MinimumLogLevel, minimumLogLevel()))
  );
  return unwrap(
    gen(function* () {
      const logs = layer$1(
        [...loggers(app.channel === "local", app.channel), ...loggers$1(options, app)],
        { mergeWithExisting: false }
      ).pipe(
        provide(compile(filesystem)),
        provide(layerJson),
        provide(layer$2),
        provide(layerFlusher),
        orDie,
        merge(succeed(MinimumLogLevel, minimumLogLevel()))
      );
      return merge(logs, yield* tracingLayer(options, app));
    })
  ).pipe(catchCause(() => local));
}
make({
  name: "observability",
  layer: suspend(() => layer()),
  deps: []
});

export { layer };
