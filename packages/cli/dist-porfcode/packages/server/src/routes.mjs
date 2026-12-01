import { node as node$1, configured, Service as Service$7 } from '../../core/src/database/database.mjs';
import { layer as layer$4 } from '../../core/src/database/v1-migration.noop.mjs';
import { node as node$5, configured as configured$3, make } from '../../core/src/app.mjs';
import { node, Service } from '../../core/src/codemode/api.mjs';
import { group } from '../../util/src/effect/layer-node.mjs';
import '../../util/src/effect/app-node.mjs';
import { httpFetch, fetchLayer, httpClient } from '../../util/src/effect/app-node-platform.mjs';
import { build } from '../../core/src/effect/app-node-builder.mjs';
import { node as node$4, configured as configured$2 } from '../../core/src/bus.mjs';
import { node as node$g } from '../../core/src/event-logger.mjs';
import { node as node$9, configured as configured$7 } from '../../core/src/filesystem/search.mjs';
import { node as node$t, Service as Service$6 } from '../../core/src/credential.mjs';
import { node as node$b, configured as configured$8 } from '../../core/src/config.mjs';
import { node as node$q, Service as Service$5 } from '../../core/src/permission/saved.mjs';
import { node as node$s } from '../../core/src/experimental/browser-tunnel.mjs';
import { node as node$r } from '../../core/src/pty/ticket.mjs';
import { node as node$3, configured as configured$1 } from '../../core/src/persistent-pty/index.mjs';
import { node as node$i, sweepNode, Service as Service$3 } from '../../core/src/project.mjs';
import { node as node$B } from '../../core/src/blob-store.mjs';
import { node as node$C } from '../../core/src/video-generation.mjs';
import { node as node$j } from '../../core/src/worktree.mjs';
import { node as node$k } from '../../core/src/session.mjs';
import { node as node$l } from '../../core/src/instance/service.mjs';
import { node as node$m } from '../../core/src/session/transfer.mjs';
import { node as node$n } from '../../core/src/session/instruction-entry.mjs';
import { node as node$d, configured as configured$a } from '../../core/src/shell/select.mjs';
import { daemonNode } from '../../core/src/shell.mjs';
import { node as node$h } from '../../core/src/job.mjs';
import { node as node$f } from '../../core/src/kv.mjs';
import { node as node$e, configured as configured$b } from '../../core/src/mcp/index.mjs';
import { node as node$a, layerWith, Service as Service$1 } from '../../util/src/global.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$c, configured as configured$9 } from '../../core/src/instruction-discovery.mjs';
import { node as node$x } from '../../core/src/location-service-map.mjs';
import { node as node$y } from '../../core/src/location-activity.mjs';
import { node as node$G } from '../../core/src/machine/identity.mjs';
import { node as node$F } from '../../core/src/machine/machines.mjs';
import { node as node$D } from '../../core/src/session/search-build.mjs';
import { node as node$6, configured as configured$4 } from '../../core/src/models-dev.mjs';
import { node as node$z } from '../../core/src/session/execution/restart.mjs';
import { node as node$A } from '../../core/src/automation.mjs';
import { node as node$p, Service as Service$4 } from '../../core/src/plugin/update.mjs';
import { node as node$o } from '../../core/src/plugin/sdk.mjs';
import { node as node$u, Service as Service$2 } from '../../core/src/wellknown.mjs';
import { node as node$H } from '../../core/src/push/list.mjs';
import { node as node$I } from '../../core/src/push/sender.mjs';
import { node as node$J } from '../../core/src/push/watcher.mjs';
import { connectorNode, node as node$E } from '../../core/src/workspace.mjs';
import { node as node$2 } from '../../core/src/environment/workspace-connector.mjs';
import { node as node$7, configured as configured$5 } from '../../core/src/filesystem/watcher.mjs';
import { node as node$8, configured as configured$6 } from '../../core/src/filesystem/file-watch.mjs';
import { Api } from './api.mjs';
import { Config } from './auth.mjs';
import { node as node$w } from './space-store.mjs';
import { CorsConfig } from './cors.mjs';
import { handlers } from './handlers.mjs';
import { MachinesFlag } from './handlers/machine.mjs';
import { authorizationLayer } from './middleware/authorization.mjs';
import { schemaErrorLayer } from './middleware/schema-error.mjs';
import { defectResponseLayer } from './middleware/defect-response.mjs';
import { node as node$v } from './pairing.mjs';
import { layer as layer$2 } from './location.mjs';
import { formLocationLayer } from './middleware/form-location.mjs';
import { sessionLocationLayer } from './middleware/session-location.mjs';
import { layer } from './server-info.mjs';
import { some, none, map, isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { encode } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { succeed, unwrap, flatMap, succeedContext, merge, provide, provideMerge, tap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { suspend, fail, gen, promise, sync, tryPromise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { pick, get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { layer as layer$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { provideRequest, layer as layer$3, RouterConfig, HttpRouter } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { toWebHandlerWith } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpEffect.mjs';

const applicationServiceNodes = [
  node$5,
  node,
  node$a,
  FSUtil.node,
  node$1,
  node$f,
  node$4,
  // Before the jobs and sessions, so they are released after them: a shutdown's interrupted shell calls and jobs
  // still reach the daemon to stop their commands, and a command being created never falls back to spawning.
  node$3,
  // Daemon-run shell commands belong to the server, so a Location closing never takes them down.
  daemonNode,
  node$g,
  httpClient,
  node$h,
  node$i,
  sweepNode,
  node$j,
  node$k,
  node$l,
  node$m,
  node$n,
  node$o,
  node$p,
  node$q,
  node$r,
  node$s,
  node$t,
  node$u,
  node$v,
  node$w,
  node$x,
  node$y,
  node$z,
  node$A,
  // Read by the blob route.
  node$B,
  // Started with the server, so its leader election and polling resume jobs even before anyone calls the video API.
  node$C,
  node$D,
  node$E,
  // The machine list: where a carrier hands over the workers dialing in from other computers.
  node$F,
  MachinesFlag.node,
  // The home's key, which the link's handshake signs with.
  node$G,
  node$8,
  node$H,
  node$I,
  node$J
];
const applicationServices = group(applicationServiceNodes);
function createRoutes(options = {}, serviceURLs = () => [], overrides = []) {
  return makeRoutes(options.password ? some(options.password) : none(), options, serviceURLs, overrides);
}
function makeRoutes(password, options, serviceURLs, overrides) {
  const auth = Config.configLayer({ password });
  const credential = map(password, (value) => `Basic ${encode(`opencode:${value}`)}`);
  let internal;
  const standard = [
    node.replace(
      succeed(
        Service,
        Service.of({
          fetch: (request) => suspend(() => {
            const handle = internal;
            if (!handle) return fail(new Error("The OpenCode API is not ready yet."));
            if (isSome(credential)) request.headers.set("authorization", credential.value);
            return tryPromise({
              try: () => handle(request),
              catch: (error) => error instanceof Error ? error : new Error(String(error))
            });
          })
        })
      )
    ),
    node$1.replace(configured(options.database)),
    node$2.replace(connectorNode),
    node$3.replace(configured$1(options.pty)),
    node$4.replace(configured$2({ persist: options.events?.persist })),
    node$5.replace(configured$3(options.app)),
    node$6.replace(configured$4(options.models)),
    httpFetch.replace(fetchLayer(options.fetch)),
    node$7.replace(configured$5({ enabled: options.fs?.filewatcher })),
    node$8.replace(configured$6({ enabled: options.fs?.filewatcher })),
    node$9.replace(configured$7({ fff: options.fs?.fff })),
    node$a.replace(layerWith(options.config?.directory ? { config: options.config.directory } : {})),
    node$b.replace(
      configured$8({
        project: options.config?.project,
        claude: options.config?.claude,
        file: options.config?.file,
        content: options.config?.content
      })
    ),
    node$c.replace(
      configured$9({
        project: options.config?.project,
        claude: options.instructions?.claude
      })
    ),
    node$d.replace(configured$a({ gitbash: options.windows?.gitbash })),
    node$e.replace(
      configured$b({
        clientInfo: {
          name: "opencode",
          version: options.app?.version ?? "unknown"
        }
      })
    )
  ];
  const build$1 = (overrides2) => build(applicationServices, [...standard, ...overrides2]);
  const serviceLayer = options.simulation ? unwrap(
    gen(function* () {
      const { simulationReplacements } = yield* promise(() => import('../../simulation/src/backend/index.mjs'));
      const simulation = yield* simulationReplacements({ version: make(options.app).version });
      return build$1([...overrides, ...simulation]);
    })
  ) : build$1(overrides);
  return serviceLayer.pipe(
    flatMap((context) => {
      const services = succeedContext(context);
      const requestServices = merge(
        succeedContext(
          pick(
            Service$7,
            Service$6,
            Service$5,
            Service$4,
            Service$3,
            Service$2
          )(context)
        ),
        layer(serviceURLs, get(context, Service$1).tmp, options.app)
      );
      const api = layer$1(Api, { openapiPath: "/openapi.json" }).pipe(
        provide(handlers.pipe(provide(services), provide(succeed(CorsConfig, options)))),
        provide(formLocationLayer),
        provide(sessionLocationLayer),
        provide(layer$2),
        provide(authorizationLayer),
        provide(schemaErrorLayer),
        provide(auth),
        provideRequest(requestServices),
        merge(defectResponseLayer),
        provideMerge(services),
        // MCP server names are path parameters, and clients name servers longer than find-my-way's default 100 characters.
        provideMerge(
          layer$3.pipe(provide(succeed(RouterConfig)({ maxParamLength: 512 })))
        ),
        tap(
          (context2) => sync(() => {
            internal = get(context2, HttpRouter).asHttpEffect().pipe(toWebHandlerWith(context2));
          })
        )
      );
      return merge(api, layer$4.pipe(provide(services)));
    })
  );
}

export { createRoutes };
