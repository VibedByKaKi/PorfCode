import * as ConfigObservers from "./observers.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service as Service$9 } from '../../../../util/src/global.mjs';
import path__default from 'path';
import { Service, latest } from '../../config.mjs';
import { Service as Service$3 } from '../../filesystem/location-watcher-policy.mjs';
import { Service as Service$2 } from '../../image.mjs';
import { Service as Service$8 } from '../../location.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Service as Service$1 } from '../../session/compaction.mjs';
import { Service as Service$4 } from '../../shell/select.mjs';
import { Service as Service$5 } from '../../snapshot.mjs';
import { Service as Service$6 } from '../../tool-output.mjs';
import { Service as Service$7 } from '../../worktree/strategies.mjs';
import { observe } from './entry-observer.mjs';
import { fn, succeed, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function observer(input) {
  return define({
    id: input.id,
    effect: fn(function* (ctx) {
      const config = yield* Service;
      const domain = yield* input.service(ctx);
      const loaded = yield* observe(config, ctx.event, domain.reload());
      yield* input.apply(domain, loaded);
    })
  });
}
const image = observer({
  id: "opencode.config.image",
  service: () => Service$2,
  apply: (image2, loaded) => image2.transform((editor) => {
    for (const entry of loaded.entries) {
      if (entry.type !== "document") continue;
      const configured = entry.info.media?.image;
      if (!configured) continue;
      editor.configure({
        ...configured.auto_resize === void 0 ? {} : { autoResize: configured.auto_resize },
        ...configured.max_width === void 0 ? {} : { maxWidth: configured.max_width },
        ...configured.max_height === void 0 ? {} : { maxHeight: configured.max_height },
        ...configured.max_base64_bytes === void 0 ? {} : { maxBase64Bytes: configured.max_base64_bytes }
      });
    }
  })
});
const compaction = observer({
  id: "opencode.config.compaction",
  service: () => Service$1,
  apply: (compaction2, loaded) => compaction2.transform((editor) => {
    for (const entry of loaded.entries) {
      if (entry.type !== "document" || !entry.info.compaction) continue;
      editor.configure({
        ...entry.info.compaction.auto === void 0 ? {} : { auto: entry.info.compaction.auto },
        ...entry.info.compaction.background === void 0 ? {} : { background: entry.info.compaction.background },
        ...entry.info.compaction.buffer === void 0 ? {} : { buffer: entry.info.compaction.buffer },
        ...entry.info.compaction.keep?.tokens === void 0 ? {} : { keep: entry.info.compaction.keep.tokens }
      });
    }
  })
});
const toolOutput = observer({
  id: "opencode.config.tool-output",
  service: () => Service$6,
  apply: (output, loaded) => output.transform((editor) => {
    const configured = latest(loaded.entries, "tool_output");
    if (!configured) return;
    editor.configure({
      ...configured.max_lines === void 0 ? {} : { maxLines: configured.max_lines },
      ...configured.max_bytes === void 0 ? {} : { maxBytes: configured.max_bytes }
    });
  })
});
const snapshot = observer({
  id: "opencode.config.snapshot",
  service: () => Service$5,
  apply: (snapshot2, loaded) => snapshot2.transform((editor) => {
    const configured = latest(loaded.entries, "snapshots");
    if (configured === void 0) return;
    editor.configure(configured);
  })
});
const shell = observer({
  id: "opencode.config.shell",
  service: () => Service$4,
  apply: (shell2, loaded) => shell2.transform((editor) => {
    const configured = latest(loaded.entries, "shell");
    if (configured) editor.configure(configured);
  })
});
const websearch = observer({
  id: "opencode.config.websearch",
  service: (ctx) => succeed(ctx.websearch),
  apply: (websearch2, loaded) => websearch2.transform((editor) => {
    const selection = latest(loaded.entries, "websearch");
    if (selection === false) editor.default.set(false);
    if (selection) editor.default.set(selection.provider);
  })
});
const locationWatcher = observer({
  id: "opencode.config.location-watcher",
  service: () => Service$3,
  apply: (policy, loaded) => policy.transform((editor) => {
    for (const entry of loaded.entries) {
      if (entry.type !== "document" || !entry.info.watcher?.ignore) continue;
      editor.add(entry.info.watcher.ignore);
    }
  })
});
const worktree = observer({
  id: "opencode.config.worktree",
  service: () => Service$7,
  apply: (worktrees, loaded) => gen(function* () {
    const location$1 = yield* Service$8;
    const global$1 = yield* Service$9;
    yield* worktrees.transform((editor) => {
      for (const entry of loaded.entries) {
        if (entry.type !== "document" || !entry.info.worktree) continue;
        const directory = entry.info.worktree.directory;
        editor.configure({
          directory: AbsolutePath.make(
            directory.startsWith("~/") ? path__default.join(global$1.home, directory.slice(2)) : path__default.resolve(location$1.project.canonical, directory)
          )
        });
      }
    });
  })
});

export { compaction, image, locationWatcher, shell, snapshot, toolOutput, websearch, worktree };
