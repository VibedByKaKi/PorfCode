import * as PluginSourceDirectory from "./source-directory.mjs";
import '../../../util/src/fs-util.mjs';
import path__default from 'path';
import { fn, forEach, orElseSucceed, map, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { some, none, toArray } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const names = ["plugin", "plugins"];
const discover = fn("PluginSourceDirectory.discover")(function* (fs, directory) {
  const children = (yield* forEach(
    names,
    (source) => fs.readDirectoryEntries(path__default.join(directory, source)).pipe(
      orElseSucceed(() => []),
      map((entries) => entries.map((entry) => ({ ...entry, target: path__default.join(directory, source, entry.name) })))
    )
  )).flat().sort((a, b) => a.target < b.target ? -1 : a.target > b.target ? 1 : 0);
  const targets = yield* forEach(
    children,
    (entry) => gen(function* () {
      const source = entry.target.endsWith(".ts") || entry.target.endsWith(".js");
      if (entry.type === "File" && source) return some(entry.target);
      if (entry.type === "Directory") return some(entry.target);
      if (entry.type !== "SymbolicLink") return none();
      if (source && (yield* fs.isFile(entry.target))) return some(entry.target);
      if (yield* fs.isDir(entry.target)) return some(entry.target);
      return none();
    })
  );
  return targets.flatMap(toArray);
});

export { discover, names };
