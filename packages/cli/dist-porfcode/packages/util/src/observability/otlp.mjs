import * as Otlp from "./otlp.mjs";
import { runID } from './shared.mjs';
import { fnUntraced, all, promise, acquireRelease, flatMap, ignoreCause } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, effectContext, buildWithScope } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/observability/OtlpLogger.mjs';
import { close, make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';

function parseHeaders(value) {
  return value ? value.split(",").reduce(
    (acc, entry) => {
      const [key, ...value2] = entry.split("=");
      acc[key] = value2.join("=");
      return acc;
    },
    {}
  ) : void 0;
}
function resourceAttributes() {
  const value = process.env.OTEL_RESOURCE_ATTRIBUTES;
  if (!value) return {};
  try {
    return Object.fromEntries(
      value.split(",").map((entry) => {
        const index = entry.indexOf("=");
        if (index < 1) throw new Error("Invalid OTEL_RESOURCE_ATTRIBUTES entry");
        return [decodeURIComponent(entry.slice(0, index)), decodeURIComponent(entry.slice(index + 1))];
      })
    );
  } catch {
    return {};
  }
}
function resource(app = { client: "opencode", version: "unknown", channel: "local" }) {
  return {
    serviceName: "opencode",
    serviceVersion: app.version,
    attributes: {
      ...resourceAttributes(),
      "deployment.environment.name": app.channel,
      "opencode.client": app.client,
      "opencode.run": runID(),
      "service.instance.id": runID()
    }
  };
}
function loggers(options, app) {
  if (!options?.endpoint) return [];
  return [
    make({
      url: `${options.endpoint}/v1/logs`,
      resource: resource(app),
      headers: parseHeaders(options.headers)
    })
  ];
}
const tracingLayer = fnUntraced(function* (options, app) {
  if (!options?.endpoint) return empty;
  const [{ layer }, { OTLPTraceExporter }, { BatchSpanProcessor }, { AsyncLocalStorageContextManager }, { context }] = yield* all(
    [
      promise(() => import('../../../../node_modules/.bun/@effect_opentelemetry@4.1.0_539c5b13a6390655/node_modules/@effect/opentelemetry/dist/NodeSdk.mjs')),
      promise(() => import('../../../../node_modules/.bun/@opentelemetry_exporter-trace-otlp-http@0.219.0_460773ef8ff1e07c/node_modules/@opentelemetry/exporter-trace-otlp-http/build/esm/index.mjs')),
      promise(() => import('../../../../node_modules/.bun/@opentelemetry_sdk-trace-base@2.8.0_460773ef8ff1e07c/node_modules/@opentelemetry/sdk-trace-base/build/esm/index.mjs')),
      promise(() => import('../../../../_virtual/index5.mjs').then(n => n.i)),
      promise(() => import('../../../../node_modules/.bun/@opentelemetry_api@1.9.0/node_modules/@opentelemetry/api/build/esm/index.mjs'))
    ],
    { concurrency: "unbounded" }
  );
  const manager = new AsyncLocalStorageContextManager();
  manager.enable();
  context.setGlobalContextManager(manager);
  const tracing = layer(() => ({
    resource: resource(app),
    spanProcessor: new BatchSpanProcessor(
      new OTLPTraceExporter({
        url: `${options.endpoint}/v1/traces`,
        headers: parseHeaders(options.headers)
      })
    )
  }));
  return effectContext(
    acquireRelease(make$1(), (scope, exit) => close(scope, exit).pipe(ignoreCause)).pipe(
      flatMap((scope) => buildWithScope(tracing, scope))
    )
  );
});

export { loggers, resource, tracingLayer };
