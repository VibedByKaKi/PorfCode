import { EOL } from 'node:os';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { isInstallablePackage, Service as Service$2 } from '../../../../../util/src/npm.mjs';
import { Service as Service$1 } from '../../../config/config.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { fn, promise, forEach, gen, exit, fail } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure, isSuccess } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { pretty } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const inspect = fn("cli.plugin.inspect")(function* (selected) {
  const { endpoint } = yield* resolve();
  const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
  const location = { directory: process.cwd() };
  const listed = yield* promise(() => client$1.plugin.list({ location }));
  const serverTargets = new Set(
    listed.data.flatMap((plugin) => plugin.source.type === "package" ? [plugin.source.target] : [])
  );
  const server = selected === void 0 || serverTargets.has(selected) ? yield* promise(() => client$1.plugin.check({ location, ...selected ? { target: selected } : {} })) : listed;
  const serverItems = server.data.flatMap((plugin) => {
    if (plugin.source.type !== "package") return [];
    if (selected !== void 0 && plugin.source.target !== selected) return [];
    return [
      {
        runtime: "Server",
        target: plugin.source.target,
        name: plugin.id ?? plugin.source.target,
        ...plugin.source.version ? { version: displayVersion(plugin.source.version) } : {},
        outdated: plugin.source.outdated === true,
        ...plugin.state.status === "failed" ? { error: plugin.state.error } : {}
      }
    ];
  });
  const config = yield* Service$1;
  const info = yield* config.get();
  const configured = [
    ...new Set(
      (info.plugins ?? []).flatMap((entry) => {
        const target = typeof entry === "string" ? entry : entry.package;
        if (target.startsWith("-") || target === "*" || target.endsWith(".*") || target.startsWith("opencode.")) return [];
        return [target];
      })
    )
  ];
  const tuiTargets = yield* promise(async () => {
    const installable = await Promise.all(configured.map((target) => isInstallablePackage(target)));
    return configured.filter((target, index) => installable[index] && (selected === void 0 || target === selected));
  });
  const npm = yield* Service$2;
  const tuiItems = yield* forEach(
    tuiTargets,
    (target) => gen(function* () {
      const installed = yield* npm.resolve(target);
      const outdated = yield* npm.check(target).pipe(exit);
      return {
        runtime: "TUI",
        target,
        name: target,
        ...installed.version ? { version: displayVersion(installed.version) } : {},
        outdated: isSuccess(outdated) && outdated.value,
        ...isFailure(outdated) ? { error: pretty(outdated.cause) } : {}
      };
    }),
    { concurrency: "unbounded" }
  );
  const items = [...serverItems, ...tuiItems];
  if (selected !== void 0 && !items.length) return yield* fail(new Error(`Plugin is not configured: ${selected}`));
  return { client: client$1, location, items };
});
function displayVersion(version) {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(version) ? version.slice(0, 7) : version;
}
function format(items) {
  return ["Server", "TUI"].flatMap((runtime) => {
    const rows = items.filter((item) => item.runtime === runtime);
    if (!rows.length) return [];
    return [
      runtime,
      ...rows.map(
        (item) => `  ${item.name}${item.version ? ` ${item.version}` : ""} (${item.error ? "check failed" : item.outdated ? "update available" : "current"})`
      )
    ];
  }).join(EOL);
}

export { displayVersion, format, inspect };
