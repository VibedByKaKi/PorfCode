import '../../../core/src/plugin.mjs';
import { Service as Service$1 } from '../../../core/src/plugin/update.mjs';
import { PluginNotFoundError, InvalidRequestError, ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, succeed, forEach, map, exit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service } from '../../../core/src/plugin/service.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const PluginHandler = group(
  Api,
  "server.plugin",
  (handlers) => handlers.handle(
    "plugin.list",
    () => gen(function* () {
      return yield* response(Service.use((plugin) => plugin.list()));
    })
  ).handle(
    "plugin.gui",
    (ctx) => gen(function* () {
      const plugins = yield* Service;
      const bundle = yield* plugins.gui(ctx.query.id);
      if (!bundle)
        return yield* new PluginNotFoundError({
          pluginID: ctx.query.id,
          message: `No active plugin with a ./gui-experimental bundle: ${ctx.query.id}`
        });
      return yield* response(succeed(bundle));
    })
  ).handle(
    "plugin.check",
    (ctx) => gen(function* () {
      const plugins = yield* Service;
      const inventory = yield* plugins.list();
      const targets = [
        ...new Set(inventory.flatMap((plugin) => plugin.source.type === "package" ? [plugin.source.target] : []))
      ].filter((target) => ctx.payload.target === void 0 || target === ctx.payload.target);
      if (ctx.payload.target !== void 0 && !targets.length)
        return yield* new InvalidRequestError({
          message: `Plugin package is not in the current server inventory: ${ctx.payload.target}`,
          field: "target"
        });
      const updates = yield* Service$1;
      const outdated = new Map(
        yield* forEach(
          targets,
          (target) => updates.check(target, { refresh: true }).pipe(map((value) => [target, value])),
          { concurrency: "unbounded" }
        )
      );
      return yield* response(
        succeed(
          inventory.map((plugin) => {
            if (plugin.source.type !== "package" || !outdated.has(plugin.source.target)) return plugin;
            return {
              ...plugin,
              source: {
                type: "package",
                target: plugin.source.target,
                ...plugin.source.version ? { version: plugin.source.version } : {},
                ...outdated.get(plugin.source.target) ? { outdated: true } : {},
                ...plugin.source.updating ? { updating: true } : {}
              }
            };
          })
        )
      );
    })
  ).handle(
    "plugin.update",
    (ctx) => gen(function* () {
      const plugins = yield* Service;
      const inventory = new Set(
        (yield* plugins.list()).flatMap((plugin) => plugin.source.type === "package" ? [plugin.source.target] : [])
      );
      const unknown = ctx.payload.targets.filter((target) => !inventory.has(target));
      if (unknown.length)
        return yield* new InvalidRequestError({
          message: `Plugin packages are not in the current server inventory: ${unknown.join(", ")}`,
          field: "targets"
        });
      const updates = yield* Service$1;
      const failures = yield* forEach(
        ctx.payload.targets,
        (target) => updates.update(target).pipe(
          exit,
          map((exit) => isFailure(exit) ? [`${target}: ${pretty(exit.cause)}`] : [])
        ),
        { concurrency: "unbounded" }
      ).pipe(map((results) => results.flat()));
      if (failures.length)
        return yield* new ServiceUnavailableError({
          message: `Failed to update plugin packages: ${failures.join("; ")}`,
          service: "plugin"
        });
    })
  )
);

export { PluginHandler };
