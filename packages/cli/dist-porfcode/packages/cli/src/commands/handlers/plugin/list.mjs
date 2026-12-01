import { EOL } from 'node:os';
import path__default from 'node:path';
import { make } from '../../../../../client/src/promise/client.mjs';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { resolve } from '../../../services/server-connection.mjs';
import { Service as Service$1 } from '../../../config/config.mjs';
import { Service as Service$2 } from '../../../../../util/src/global.mjs';
import { Service as Service$3, isInstallablePackage } from '../../../../../util/src/npm.mjs';
import { resolve as resolve$1 } from '../../../../../plugin/src/host.mjs';
import { fileURLToPath } from 'node:url';
import { localPluginDirectories, discoverPluginTargets } from '../../../../../tui/src/plugin/discovery.mjs';
import { localSource } from '../../../../../plugin/src/source.mjs';
import { fn, promise, forEach, gen } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const list = handler(
  Commands.commands.plugin.commands.list,
  fn("cli.plugin.list")(function* (input) {
    const { endpoint } = yield* resolve();
    const client$1 = make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
    const response = yield* promise(() => client$1.plugin.list({ location: { directory: process.cwd() } }));
    const config = yield* Service$1;
    const global$1 = yield* Service$2;
    const info = yield* config.get();
    const discovered = yield* promise(
      () => localPluginDirectories(process.cwd(), global$1.config).then(discoverPluginTargets)
    );
    const npm = yield* Service$3;
    const configured = yield* forEach(
      [...info.plugins ?? [], ...discovered],
      (entry) => gen(function* () {
        const target = typeof entry === "string" ? entry : entry.package;
        if (target.startsWith("-") || target === "*" || target.endsWith(".*") || target.startsWith("opencode."))
          return [];
        const local = localSource(target, path__default.dirname(config.path));
        if (local) {
          const directory = fileURLToPath(local);
          const entrypoints = resolve$1({ directory });
          return entrypoints.tui ? [{ target: directory, version: "local" }] : [];
        }
        if (!(yield* promise(() => isInstallablePackage(target)))) return [];
        const installed = yield* npm.resolve(target);
        if (!resolve$1(installed).tui) return [];
        return [{ target, version: installed.version }];
      })
    );
    const output = format(response.data, configured.flat(), input.builtin);
    if (!output) {
      process.stdout.write("No plugins found" + EOL);
      return;
    }
    process.stdout.write(output + EOL);
  })
);
function format(plugins, tui, builtin = false) {
  const server = plugins.filter((plugin) => builtin || plugin.source.type !== "builtin").map((plugin) => ({
    id: plugin.id ?? "-",
    version: plugin.source.type === "package" ? plugin.source.version ?? "-" : plugin.source.type === "local" ? "local" : "-",
    target: plugin.source.type === "package" ? plugin.source.target : plugin.source.type === "local" ? plugin.source.path : plugin.source.type
  }));
  const targets = tui.filter(
    (item) => !plugins.some(
      (plugin) => plugin.source.type === "package" ? plugin.source.target === item.target : plugin.source.type === "local" && plugin.source.path === item.target
    )
  ).filter((plugin, index, all) => all.findIndex((candidate) => candidate.target === plugin.target) === index).map((plugin) => ({ id: "-", version: plugin.version ?? "-", target: plugin.target }));
  const rows = [...server, ...targets].toSorted((a, b) => a.id.localeCompare(b.id) || a.target.localeCompare(b.target)).map((item) => [
    item.id,
    /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(item.version) ? item.version.slice(0, 7) : item.version,
    item.target
  ]);
  if (!rows.length) return "";
  const table = [["ID", "VERSION", "SOURCE"], ...rows];
  const widths = [0, 1].map((index) => Math.max(...table.map((row) => row[index].length)));
  return table.map((row) => `${row[0].padEnd(widths[0])}  ${row[1].padEnd(widths[1])}  ${row[2]}`).join(EOL);
}

export { list as default, format };
