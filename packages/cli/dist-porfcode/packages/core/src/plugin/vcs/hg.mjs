import * as VcsHgPlugin from "./hg.mjs";
import path__default from 'path';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import '../../../../schema/src/file-diff.mjs';
import '../../../../schema/src/vcs.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Service as Service$2 } from '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service } from '../../environment/environment.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { DiffError } from '../../vcs.mjs';
import { MAX_PATCH_BYTES, emptyPatch, addPatch, deletePatch, PATCH_CONTEXT_LINES, chunksByFile, countPatch, MAX_TOTAL_PATCH_BYTES } from '../../vcs/patch.mjs';
import { fn, gen, fail, fnUntraced, orElseSucceed, all } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';

const Plugin = define({
  id: "opencode.vcs.hg",
  effect: fn("VcsHgPlugin")(function* (ctx) {
    const environment = yield* Service;
    if (!environment.local) return;
    const location$1 = yield* Service$1;
    if (location$1.vcs && location$1.vcs.type !== "hg") return;
    const processes = yield* Service$2;
    const fs = yield* FSUtil.Service;
    const adapter = make(processes, fs, {
      directory: location$1.directory,
      worktree: location$1.project.directory
    });
    yield* ctx.vcs.transform((editor) => {
      editor.add({
        id: "hg",
        name: "Mercurial",
        init: (input) => gen(function* () {
          const result = yield* processes.run(
            make$1("hg", ["init"], {
              cwd: input.worktree,
              env: { HGPLAIN: "1" },
              extendEnv: true,
              stdin: "ignore"
            })
          );
          if (result.exitCode !== 0) return yield* fail(new Error("Mercurial initialization failed"));
        }),
        info: () => adapter.info(),
        branches: (input) => adapter.branches({ search: input.search, limit: input.limit }),
        status: () => adapter.status(),
        diff: (input) => adapter.diff(input.mode, { context: input.context, base: input.base })
      });
    });
  })
});
function make(proc, fs, input) {
  const hg = makeHg(proc, input.worktree);
  const scope = path__default.relative(input.worktree, input.directory) || ".";
  const patchFor = fnUntraced(function* (item, rev, chunk) {
    if (chunk !== void 0) return chunk;
    if (item.code === "?") {
      const content = yield* fs.readFileString(path__default.join(input.worktree, item.file)).pipe(orElseSucceed(() => void 0));
      if (content === void 0 || Buffer.byteLength(content) > MAX_PATCH_BYTES) return emptyPatch(item.file);
      return addPatch(item.file, content);
    }
    if (item.code === "!") {
      const content = yield* hg.cat(rev ?? ".", item.file);
      if (content === void 0 || Buffer.byteLength(content) > MAX_PATCH_BYTES) return emptyPatch(item.file);
      return deletePatch(item.file, content);
    }
    return emptyPatch(item.file);
  });
  const diffAgainst = fnUntraced(function* (rev, options) {
    const [items, batch] = yield* all(
      [hg.status(rev, scope), hg.diff(rev, scope, { context: options?.context ?? PATCH_CONTEXT_LINES })],
      { concurrency: 2 }
    );
    const chunks = chunksByFile(batch, () => void 0);
    const list = [];
    for (const item of items.toSorted((a, b) => a.file.localeCompare(b.file))) {
      const patch = yield* patchFor(item, rev, chunks.get(item.file));
      const counts = countPatch(patch);
      list.push({
        file: item.file,
        patch,
        additions: counts.additions,
        deletions: counts.deletions,
        status: item.status
      });
    }
    return list;
  });
  return {
    info: fn("VcsHg.info")(function* () {
      return { branch: { current: yield* hg.branch(), default: "default" } };
    }),
    branches: fn("VcsHg.branches")(function* () {
      return [];
    }),
    status: fn("VcsHg.status")(function* () {
      return (yield* diffAgainst(void 0, { context: 0 })).map(
        (item) => ({
          file: item.file,
          additions: item.additions,
          deletions: item.deletions,
          status: item.status
        })
      );
    }),
    diff: fn("VcsHg.diff")(function* (mode, options) {
      if (mode === "working") return yield* diffAgainst(void 0, options);
      if (mode === "committed" || options?.base !== void 0) {
        return yield* new DiffError({
          message: "The Mercurial provider does not support committed reviews or explicit bases"
        });
      }
      const branch = yield* hg.branch();
      if (!branch || branch === "default") return [];
      const ancestor = yield* hg.ancestor();
      if (!ancestor) return [];
      return yield* diffAgainst(ancestor, options);
    })
  };
}
const kind = (code) => {
  if (code === "A" || code === "?") return "added";
  if (code === "R" || code === "!") return "deleted";
  return "modified";
};
function makeHg(proc, worktree) {
  const run = fnUntraced(
    function* (args, opts) {
      const result = yield* proc.run(
        make$1("hg", args, {
          cwd: worktree,
          env: { HGPLAIN: "1" },
          extendEnv: true,
          stdin: "ignore"
        }),
        { maxOutputBytes: opts?.maxOutputBytes }
      );
      return {
        exitCode: result.exitCode,
        text: () => result.stdout.toString("utf8"),
        truncated: result.stdoutTruncated || result.stderrTruncated
      };
    },
    orElseSucceed(() => ({ exitCode: 1, text: () => "", truncated: false }))
  );
  const status = fn("VcsHg.statusNames")(function* (rev, scope) {
    const result = yield* run(["status", "-0", ...rev ? ["--rev", rev] : [], scope]);
    if (result.exitCode !== 0) return [];
    return result.text().split("\0").filter(Boolean).flatMap((entry) => {
      const code = entry.slice(0, 1);
      const file = entry.slice(2);
      if (!file) return [];
      return [{ file, code, status: kind(code) }];
    });
  });
  const diff = fn("VcsHg.diffPatch")(function* (rev, scope, options) {
    const result = yield* run(
      ["diff", "--git", "--unified", String(options.context), ...rev ? ["-r", rev] : [], scope],
      { maxOutputBytes: MAX_TOTAL_PATCH_BYTES }
    );
    if (result.exitCode !== 0) return { text: "", truncated: false };
    return { text: result.text(), truncated: result.truncated };
  });
  const branch = fn("VcsHg.branch")(function* () {
    const result = yield* run(["branch"]);
    if (result.exitCode !== 0) return void 0;
    return result.text().trim() || void 0;
  });
  const ancestor = fn("VcsHg.ancestor")(function* () {
    const result = yield* run(["log", "-r", "ancestor(., default)", "-T", "{node}"]);
    if (result.exitCode !== 0) return void 0;
    return result.text().trim() || void 0;
  });
  const cat = fn("VcsHg.cat")(function* (rev, file) {
    const result = yield* run(["cat", "-r", rev, "--", file], { maxOutputBytes: MAX_PATCH_BYTES });
    if (result.exitCode !== 0 || result.truncated) return void 0;
    return result.text();
  });
  return { status, diff, branch, ancestor, cat };
}

export { Plugin };
