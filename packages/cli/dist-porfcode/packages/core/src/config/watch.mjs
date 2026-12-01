import * as ConfigWatch from "./watch.mjs";
import path__default from 'path';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { names } from './discovery.mjs';
import { fnUntraced, forEach, orElseSucceed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function key(file) {
  return path__default.normalize(file).toLowerCase();
}
const inputs = fnUntraced(function* (sources, references) {
  const fs = yield* FSUtil.Service;
  const real = yield* forEach(references, (file) => fs.realPath(file).pipe(orElseSucceed(() => file)), {
    concurrency: "unbounded"
  });
  const roots = [
    ...sources.system ? [sources.system.path] : [],
    ...sources.global ? [sources.global] : [],
    ...sources.project.map((root) => root.path)
  ];
  const paths = new Set(
    [
      ...roots,
      ...roots.flatMap((root) => names.map((name) => path__default.join(root, name))),
      ...sources.direct,
      ...sources.claude,
      ...sources.agents,
      ...sources.explicit ? [sources.explicit] : [],
      ...references,
      ...real
    ].map(key)
  );
  return (file) => paths.has(key(file));
});
function plan(sources) {
  const directories = [
    ...sources.system?.present ? [sources.system.path] : [],
    ...sources.global ? [sources.global] : [],
    ...sources.project.filter((root) => root.present).map((root) => root.path)
  ];
  const files = [
    ...sources.system ? [sources.system.path] : [],
    ...sources.direct,
    ...sources.project.map((root) => root.path),
    ...sources.claude,
    ...sources.agents,
    ...sources.explicit ? [sources.explicit] : []
  ];
  const parents = Map.groupBy(
    files.filter((file) => !directories.some((directory) => file !== directory && FSUtil.contains(directory, file))),
    (file) => path__default.dirname(file)
  );
  return new Map(
    [
      ...directories.map((path2) => ({
        path: path2,
        type: "directory",
        ignore: FSUtil.ignoreGlobs
      })),
      ...Array.from(parents, ([parent, files2]) => ({
        path: parent,
        type: "entries",
        names: [...new Set(files2.map((file) => path__default.basename(file)))].toSorted()
      }))
    ].map((target) => [JSON.stringify(target), target])
  );
}

export { inputs, plan };
