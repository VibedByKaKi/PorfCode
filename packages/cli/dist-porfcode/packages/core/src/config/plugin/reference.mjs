import * as ConfigReferencePlugin from "./reference.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import '../../../../schema/src/config.mjs';
import '../../../../schema/src/config/reference.mjs';
import path__default from 'path';
import { Service } from '../../config.mjs';
import { LocalSource, GitSource } from '../../reference.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Service as Service$2 } from '../../../../util/src/global.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { observe } from './entry-observer.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Plugin = define({
  id: "opencode.config.reference",
  effect: fn(function* (ctx) {
    const config = yield* Service;
    const location$1 = yield* Service$1;
    const global$1 = yield* Service$2;
    const loaded = yield* observe(config, ctx.event, ctx.reference.reload());
    yield* ctx.reference.transform((editor) => {
      for (const doc of loaded.entries.filter((entry) => entry.type === "document")) {
        const directory = doc.path ? path__default.dirname(doc.path) : location$1.directory;
        for (const [name, entry] of Object.entries(doc.info.references ?? {})) {
          if (!validAlias(name)) continue;
          const description = typeof entry === "string" ? void 0 : entry.description;
          const hidden = typeof entry === "string" ? void 0 : entry.hidden;
          editor.add(
            name,
            local(entry) ? LocalSource.make({
              type: "local",
              path: AbsolutePath.make(
                localPath(directory, global$1.home, typeof entry === "string" ? entry : entry.path)
              ),
              ...description === void 0 ? {} : { description },
              ...hidden === void 0 ? {} : { hidden }
            }) : GitSource.make({
              type: "git",
              repository: typeof entry === "string" ? entry : entry.repository,
              ...entry.branch === void 0 ? {} : { branch: entry.branch },
              ...description === void 0 ? {} : { description },
              ...hidden === void 0 ? {} : { hidden }
            })
          );
        }
      }
    });
  })
});
function validAlias(name) {
  return name.length > 0 && !/[\/\s`,]/.test(name);
}
function local(entry) {
  return typeof entry === "string" ? entry.startsWith(".") || entry.startsWith("/") || entry.startsWith("~") : "path" in entry;
}
function localPath(directory, home, value) {
  if (value.startsWith("~/")) return path__default.join(home, value.slice(2));
  return path__default.isAbsolute(value) ? value : path__default.resolve(directory, value);
}

export { Plugin };
