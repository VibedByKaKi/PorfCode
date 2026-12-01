import * as VcsGitPlugin from "./git.mjs";
import { randomUUID } from 'crypto';
import require$$0 from 'fs/promises';
import os__default from 'os';
import path__default from 'path';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import '../../../../schema/src/file-diff.mjs';
import '../../../../schema/src/vcs.mjs';
import { Service as Service$2 } from '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service } from '../../environment/environment.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { DiffError } from '../../vcs.mjs';
import { gitExecutable } from '../../util/git-executable.mjs';
import { MAX_TOTAL_PATCH_BYTES, PATCH_CONTEXT_LINES, splitGitPatch, chunksByFile, MAX_PATCH_BYTES, emptyPatch } from '../../vcs/patch.mjs';
import { fn, gen, fail, all, map, succeed, forEach, fnUntraced, orElseSucceed, promise, acquireUseRelease } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';

const Plugin = define({
  id: "opencode.vcs.git",
  effect: fn("VcsGitPlugin")(function* (ctx) {
    const environment = yield* Service;
    if (!environment.local) return;
    const location$1 = yield* Service$1;
    if (location$1.vcs && location$1.vcs.type !== "git") return;
    const processes = yield* Service$2;
    const adapter = make(processes, {
      directory: location$1.directory,
      worktree: location$1.project.directory
    });
    yield* ctx.vcs.transform((editor) => {
      editor.add({
        id: "git",
        name: "Git",
        init: (input) => gen(function* () {
          const result = yield* processes.run(
            make$1(gitExecutable(), ["init"], { cwd: input.worktree, stdin: "ignore" })
          );
          if (result.exitCode !== 0) return yield* fail(new Error("Git initialization failed"));
        }),
        info: () => adapter.info(),
        base: () => adapter.base(),
        branches: (input) => adapter.branches({ search: input.search, limit: input.limit }),
        status: () => adapter.status(),
        diff: (input) => adapter.diff(input.mode, { context: input.context, base: input.base, untracked: input.untracked })
      });
    });
  })
});
function make(proc, input) {
  const ctx = { proc, git: makeGit(proc), directory: input.directory, worktree: input.worktree };
  return {
    info: fn("VcsGit.info")(function* () {
      const [current, root] = yield* all([ctx.git.branch(ctx.directory), ctx.git.defaultBranch(ctx.directory)], {
        concurrency: 2
      });
      return { branch: { current, default: root?.name } };
    }),
    base: () => ctx.git.base(ctx.directory),
    branches: fn("VcsGit.branches")(function* (options) {
      return yield* ctx.git.branches(ctx.directory, options);
    }),
    status: fn("VcsGit.status")(function* () {
      const git = ctx.git;
      const ref = (yield* git.hasHead(ctx.directory)) ? "HEAD" : void 0;
      const [list, stats] = yield* all(
        [
          statusItems(ctx).pipe(map((result) => result.list)),
          ref ? git.stats(ctx.directory, ref) : succeed([])
        ],
        { concurrency: 2 }
      );
      const map$1 = nums(stats);
      const untracked = yield* untrackedBatch(
        ctx,
        list.filter((item) => item.status === "added" && !map$1.has(item.file)).map((item) => item.file)
      );
      return yield* forEach(
        list.toSorted((a, b) => a.file.localeCompare(b.file)),
        (item) => gen(function* () {
          const stat = map$1.get(item.file) ?? (item.status === "added" ? untracked.stats.get(item.file) ?? (yield* git.statUntracked(ctx.worktree, item.file)) : void 0);
          return {
            file: item.file,
            additions: stat?.additions ?? 0,
            deletions: stat?.deletions ?? 0,
            status: item.status
          };
        })
      );
    }),
    diff: fn("VcsGit.diff")(function* (mode, options) {
      const git = ctx.git;
      if (mode === "working") {
        return yield* track(ctx, (yield* git.hasHead(ctx.directory)) ? "HEAD" : void 0, options);
      }
      if (!(yield* git.hasHead(ctx.directory))) {
        return mode === "committed" ? [] : yield* track(ctx, void 0, options);
      }
      const base = options?.base ?? (yield* git.defaultBranch(ctx.directory))?.ref;
      const ref = base ? yield* git.mergeBase(ctx.directory, base) : void 0;
      if (!ref) {
        return yield* new DiffError({
          message: base ? `No merge base available for ${base}` : "No review base available"
        });
      }
      return yield* diffAgainstRef(ctx, ref, { ...options, target: mode === "committed" ? "HEAD" : void 0 });
    })
  };
}
const cfg = [
  "--no-optional-locks",
  "-c",
  "core.fsmonitor=false",
  "-c",
  "core.longpaths=true",
  "-c",
  "core.quotepath=false"
];
const kind = (code) => {
  if (code === "??") return "added";
  if (code.includes("U")) return "modified";
  if (code.includes("A") && !code.includes("D")) return "added";
  if (code.includes("D") && !code.includes("A")) return "deleted";
  return "modified";
};
const nuls = (text) => text.split("\0").filter(Boolean);
const numstat = (text) => nuls(text).flatMap((item) => {
  const a = item.indexOf("	");
  const b = item.indexOf("	", a + 1);
  if (a === -1 || b === -1) return [];
  const file = item.slice(b + 1);
  if (!file) return [];
  return [{ file, additions: count(item.slice(0, a)), deletions: count(item.slice(a + 1, b)) }];
});
const count = (value) => {
  const parsed = value === "-" ? 0 : Number.parseInt(value || "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
};
function makeGit(proc, env) {
  const run = fnUntraced(
    function* (args, opts) {
      const result = yield* proc.run(
        make$1(gitExecutable(), [...cfg, ...args], {
          cwd: opts.cwd,
          env,
          extendEnv: true,
          stdin: "ignore"
        }),
        { maxOutputBytes: opts.maxOutputBytes }
      );
      return {
        exitCode: result.exitCode,
        text: () => result.stdout.toString("utf8"),
        truncated: result.stdoutTruncated || result.stderrTruncated
      };
    },
    orElseSucceed(() => ({ exitCode: 1, text: () => "", truncated: false }))
  );
  const text = fnUntraced(function* (args, opts) {
    return (yield* run(args, opts)).text();
  });
  const lines = fnUntraced(function* (args, opts) {
    return (yield* text(args, opts)).split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  });
  const configured = fnUntraced(function* (cwd, list) {
    const result = yield* run(["config", "init.defaultBranch"], { cwd });
    const name = result.text().trim();
    if (!name || !list.includes(name)) return;
    return { name, ref: name };
  });
  const primary = fnUntraced(function* (cwd) {
    const list = yield* lines(["remote"], { cwd });
    if (list.includes("origin")) return "origin";
    if (list.length === 1) return list[0];
    if (list.includes("upstream")) return "upstream";
    return list[0];
  });
  const branch = fn("VcsGit.branch")(function* (cwd) {
    const result = yield* run(["symbolic-ref", "--quiet", "--short", "HEAD"], { cwd });
    if (result.exitCode !== 0) return;
    return result.text().trim() || void 0;
  });
  const branches = fn("VcsGit.branches")(function* (cwd, options) {
    const search = options?.search?.trim().toLowerCase();
    return (yield* lines(
      [
        "for-each-ref",
        "--sort=refname",
        "--sort=-committerdate",
        "--format=%(refname:lstrip=2)%00%(symref)",
        "refs/heads",
        "refs/remotes"
      ],
      { cwd }
    )).flatMap((line) => {
      const sep = line.indexOf("\0");
      if (sep === -1) return [];
      const name = line.slice(0, sep);
      if (!name || line.slice(sep + 1)) return [];
      if (search && !name.toLowerCase().includes(search)) return [];
      return [name];
    }).slice(0, options?.limit);
  });
  const defaultBranch = fn("VcsGit.defaultBranch")(function* (cwd) {
    const remote = yield* primary(cwd);
    if (remote) {
      const head = yield* run(["symbolic-ref", `refs/remotes/${remote}/HEAD`], { cwd });
      if (head.exitCode === 0) {
        const ref = head.text().trim().replace(/^refs\/remotes\//, "");
        const name = ref.startsWith(`${remote}/`) ? ref.slice(`${remote}/`.length) : "";
        if (name) return { name, ref };
      }
    }
    const list = yield* lines(["for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads"], { cwd });
    const next = yield* configured(cwd, list);
    if (next) return next;
    if (list.includes("main")) return { name: "main", ref: "main" };
    if (list.includes("master")) return { name: "master", ref: "master" };
  });
  const resolve = fnUntraced(function* (cwd, ref) {
    const result = yield* run(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`], { cwd });
    if (result.exitCode !== 0) return;
    return result.text().trim() || void 0;
  });
  const ancestor = fnUntraced(function* (cwd, commit, ref) {
    if (!/^[a-f0-9]{40,64}$/.test(commit)) return false;
    return (yield* run(["merge-base", "--is-ancestor", commit, ref], { cwd })).exitCode === 0;
  });
  const namedRef = fnUntraced(function* (cwd, input) {
    if (input === "HEAD" || input.endsWith("/HEAD") || /[~^:@{}\s]/.test(input)) return;
    const ref = (yield* text(["rev-parse", "--symbolic-full-name", "--verify", "--end-of-options", input], {
      cwd
    })).trim();
    if (!/^refs\/(heads|remotes)\/.+/.test(ref) || ref.endsWith("/HEAD") || !(yield* resolve(cwd, ref))) return;
    return { name: ref.replace(/^refs\/heads\//, "").replace(/^refs\/remotes\/[^/]+\//, ""), ref };
  });
  const base = fn("VcsGit.base")(function* (cwd) {
    if (!(yield* hasHead(cwd))) return null;
    const current = yield* branch(cwd);
    if (!current) return yield* new DiffError({ message: "Choose a review base" });
    const history = (yield* lines(
      ["reflog", "show", "--max-count=256", "--format=%H%x00%gs", `refs/heads/${current}`],
      {
        cwd
      }
    )).flatMap((line) => {
      const match = /^([a-f0-9]+)\0(.+)$/.exec(line);
      return match ? [{ commit: match[1], message: match[2] }] : [];
    });
    const renamed = history.some((entry) => entry.message.startsWith("Branch: renamed "));
    const creation = renamed ? void 0 : history.find((entry) => entry.message.startsWith("branch: Created from "));
    const origin = creation?.message.slice("branch: Created from ".length);
    if (creation && origin) {
      const candidate2 = yield* namedRef(cwd, origin);
      if (candidate2 && candidate2.name !== current && (yield* ancestor(cwd, creation.commit, "HEAD")) && (yield* ancestor(cwd, creation.commit, candidate2.ref))) {
        return { ...candidate2, source: "reflog" };
      }
    }
    const root = yield* defaultBranch(cwd);
    if (!root || current !== root.name) return yield* new DiffError({ message: "Choose a review base" });
    const candidate = yield* namedRef(cwd, root.ref);
    if (!candidate) return yield* new DiffError({ message: "The default review base is unavailable" });
    return { name: root.name, ref: candidate.ref, source: "default" };
  });
  const hasHead = fn("VcsGit.hasHead")(function* (cwd) {
    const result = yield* run(["rev-parse", "--verify", "HEAD"], { cwd });
    return result.exitCode === 0;
  });
  const mergeBase = fn("VcsGit.mergeBase")(function* (cwd, base2) {
    const ref = yield* resolve(cwd, base2);
    if (!ref) return;
    const result = yield* run(["merge-base", ref, "HEAD"], { cwd });
    if (result.exitCode !== 0) return;
    return result.text().trim() || void 0;
  });
  const status = fn("VcsGit.statusNames")(function* (cwd, untracked = "normal", names) {
    const pathspecs = names ? names.map((name) => `:(literal)${name}`) : ["."];
    return nuls(
      yield* text(
        ["status", "--porcelain=v1", `--untracked-files=${untracked}`, "--no-renames", "-z", "--", ...pathspecs],
        { cwd }
      )
    ).flatMap((item) => {
      const file = item.slice(3);
      if (!file) return [];
      const code = item.slice(0, 2);
      return [{ file, code, status: kind(code) }];
    });
  });
  const diff = fn("VcsGit.diffNames")(function* (cwd, ref, target) {
    const result = yield* run(
      ["diff", "--no-ext-diff", "--no-renames", "--name-status", "-z", ref, ...target ? [target] : [], "--", "."],
      { cwd }
    );
    if (result.exitCode !== 0) return yield* new DiffError({ message: "Unable to list Git changes" });
    const list = nuls(result.text());
    return list.flatMap((code, idx) => {
      if (idx % 2 !== 0) return [];
      const file = list[idx + 1];
      if (!code || !file) return [];
      return [{ file, code, status: kind(code) }];
    });
  });
  const stats = fn("VcsGit.stats")(function* (cwd, ref, target) {
    return numstat(
      yield* text(
        ["diff", "--no-ext-diff", "--no-renames", "--numstat", "-z", ref, ...target ? [target] : [], "--", "."],
        { cwd }
      )
    );
  });
  const diffPatch = fnUntraced(function* (cwd, args, options, mode) {
    const result = yield* run(
      [
        "diff",
        ...mode.noIndex ? ["--no-index"] : [],
        "--patch",
        "--no-ext-diff",
        "--no-renames",
        `--unified=${options?.context ?? 3}`,
        ...args
      ],
      { cwd, maxOutputBytes: options?.maxOutputBytes }
    );
    return {
      text: mode.dropTruncated && result.truncated ? "" : result.text(),
      truncated: result.truncated
    };
  });
  const patch = fn("VcsGit.patch")(function* (cwd, ref, file, options) {
    return yield* diffPatch(cwd, [ref, ...options?.target ? [options.target] : [], "--", file], options, {
      dropTruncated: true
    });
  });
  const patchAll = fn("VcsGit.patchAll")(function* (cwd, ref, options) {
    return yield* diffPatch(cwd, [ref, ...options?.target ? [options.target] : [], "--", "."], options, {
      dropTruncated: false
    });
  });
  const patchUntracked = fn("VcsGit.patchUntracked")(function* (cwd, file, options) {
    if (file.endsWith("/")) return { text: "", truncated: false };
    return yield* diffPatch(cwd, ["--", "/dev/null", file], options, { dropTruncated: true, noIndex: true });
  });
  const statUntracked = fn("VcsGit.statUntracked")(function* (cwd, file) {
    if (file.endsWith("/")) return;
    const result = yield* run(["diff", "--no-index", "--numstat", "--", "/dev/null", file], {
      cwd,
      maxOutputBytes: 4096
    });
    if (result.truncated) return;
    const parts = result.text().split("	");
    if (parts.length < 2) return;
    return { file, additions: count(parts[0]), deletions: count(parts[1]) };
  });
  const intentToAdd = fn("VcsGit.intentToAdd")(function* (cwd, list) {
    yield* run(
      [
        "--literal-pathspecs",
        "-c",
        "core.splitIndex=false",
        "add",
        "--intent-to-add",
        "--force",
        "--sparse",
        "--ignore-errors",
        `--pathspec-from-file=${list}`,
        "--pathspec-file-nul"
      ],
      { cwd }
    );
  });
  const worktreeStats = fn("VcsGit.worktreeStats")(function* (cwd) {
    return numstat(yield* text(["diff", "--no-ext-diff", "--no-renames", "--numstat", "-z"], { cwd }));
  });
  const worktreePatch = fn("VcsGit.worktreePatch")(function* (cwd, options) {
    return yield* diffPatch(cwd, [], options, { dropTruncated: false });
  });
  return {
    branch,
    branches,
    base,
    defaultBranch,
    hasHead,
    mergeBase,
    status,
    diff,
    stats,
    patch,
    patchAll,
    patchUntracked,
    statUntracked,
    intentToAdd,
    worktreeStats,
    worktreePatch
  };
}
const emptyUntracked = () => ({ stats: /* @__PURE__ */ new Map(), patches: /* @__PURE__ */ new Map() });
const untrackedBatch = fnUntraced(function* (ctx, files2, patches) {
  const eligible = yield* promise(
    () => Promise.all(
      files2.map(async (file) => {
        if (file.endsWith("/")) return;
        const stat = await require$$0.lstat(path__default.join(ctx.worktree, file)).catch(() => void 0);
        if (!stat?.isFile()) return;
        if (stat.size > MAX_TOTAL_PATCH_BYTES / 2) return;
        return file;
      })
    ).then((list) => list.filter((file) => file !== void 0))
  );
  if (eligible.length < 2) return emptyUntracked();
  return yield* acquireUseRelease(
    promise(async () => {
      const base = path__default.join(os__default.tmpdir(), `opencode-untracked-${randomUUID()}`);
      await require$$0.writeFile(`${base}.list`, eligible.map((file) => `${file}\0`).join(""));
      return base;
    }),
    (base) => gen(function* () {
      const git = makeGit(ctx.proc, { GIT_INDEX_FILE: `${base}.index` });
      yield* git.intentToAdd(ctx.worktree, `${base}.list`);
      const [stats, patch] = yield* all(
        [
          git.worktreeStats(ctx.worktree),
          patches ? git.worktreePatch(ctx.worktree, {
            context: patches.context ?? PATCH_CONTEXT_LINES,
            maxOutputBytes: MAX_TOTAL_PATCH_BYTES
          }) : succeed({ text: "", truncated: false })
        ],
        { concurrency: 2 }
      );
      const wanted = new Set(eligible);
      const headers = new Map(eligible.map((file) => [`diff --git a/${file} b/${file}`, file]));
      return {
        stats: new Map(stats.filter((item) => wanted.has(item.file)).map((item) => [item.file, item])),
        // Only chunks with the default `a/` and `b/` prefixes match the per-file output; configured
        // prefixes and quoted paths fall back to it.
        patches: new Map(
          splitGitPatch(patch).flatMap((chunk) => {
            const file = headers.get(chunk.slice(0, chunk.indexOf("\n")));
            return file === void 0 ? [] : [[file, chunk]];
          })
        )
      };
    }),
    (base) => promise(
      () => Promise.all(
        [`${base}.list`, `${base}.index`, `${base}.index.lock`].map((file) => require$$0.rm(file, { force: true }))
      )
    )
  );
});
const MAX_FOLDER_ENTRIES = 500;
const MAX_FOLDER_SCAN = 5e3;
const MAX_FOLDER_SCAN_MS = 1e3;
const statusItems = fnUntraced(function* (ctx, untracked = "files") {
  if (untracked === "files") return { list: yield* ctx.git.status(ctx.directory, "all"), more: void 0 };
  const list = yield* ctx.git.status(ctx.directory);
  const prefix = path__default.relative(ctx.worktree, ctx.directory).split(path__default.sep).join("/");
  if (!prefix || !list.some((item) => item.code === "??" && item.file.endsWith("/") && `${prefix}/`.startsWith(item.file)))
    return { list, more: void 0 };
  const names = yield* promise(() => require$$0.readdir(ctx.directory).then((items) => items.toSorted()));
  const entries = [];
  const started = Date.now();
  let checked = 0;
  while (checked < names.length && entries.length < MAX_FOLDER_ENTRIES && checked < MAX_FOLDER_SCAN && Date.now() - started < MAX_FOLDER_SCAN_MS) {
    const batch = names.slice(checked, checked + MAX_FOLDER_ENTRIES);
    checked += batch.length;
    entries.push(...yield* ctx.git.status(ctx.directory, "normal", batch));
  }
  return {
    list: entries.slice(0, MAX_FOLDER_ENTRIES),
    more: entries.length > MAX_FOLDER_ENTRIES || checked < names.length ? `${prefix}/` : void 0
  };
});
const withMore = (rows, folder) => folder === void 0 ? rows : [...rows, { file: folder, patch: "", additions: 0, deletions: 0, status: "added", more: true }];
const nums = (list) => new Map(list.map((item) => [item.file, { additions: item.additions, deletions: item.deletions }]));
const merge = (...lists) => {
  const out = /* @__PURE__ */ new Map();
  lists.flat().forEach((item) => {
    if (!out.has(item.file)) out.set(item.file, item);
  });
  return [...out.values()];
};
const emptyBatch = () => ({ patches: /* @__PURE__ */ new Map(), capped: false });
const batchPatches = fnUntraced(function* (ctx, ref, list, options) {
  if (list.length === 0) return emptyBatch();
  const result = yield* ctx.git.patchAll(ctx.directory, ref, {
    target: options?.target,
    context: options?.context ?? PATCH_CONTEXT_LINES,
    maxOutputBytes: MAX_TOTAL_PATCH_BYTES
  });
  return {
    patches: chunksByFile(result, (index) => list[index]?.file),
    capped: result.truncated
  };
});
const nativePatch = fnUntraced(function* (ctx, ref, item, options) {
  const result = item.code === "??" || !ref ? yield* ctx.git.patchUntracked(ctx.worktree, item.file, {
    context: options?.context ?? PATCH_CONTEXT_LINES,
    maxOutputBytes: MAX_PATCH_BYTES
  }) : yield* ctx.git.patch(ctx.worktree, ref, item.file, {
    target: options?.target,
    context: options?.context ?? PATCH_CONTEXT_LINES,
    maxOutputBytes: MAX_PATCH_BYTES
  });
  if (!result.truncated && result.text) return result.text;
  return emptyPatch(item.file);
});
const totalPatch = (file, patch, total) => {
  if (total + Buffer.byteLength(patch) <= MAX_TOTAL_PATCH_BYTES) return { patch, capped: false };
  return { patch: emptyPatch(file), capped: true };
};
const patchForItem = fnUntraced(function* (ctx, ref, item, batch, untracked, capped, options) {
  if (capped) return emptyPatch(item.file);
  const batched = batch.patches.get(item.file);
  if (batched !== void 0) return batched;
  if (item.code !== "??" && batch.capped) return emptyPatch(item.file);
  const prefetched = item.code === "??" || !ref ? untracked.get(item.file) : void 0;
  if (prefetched !== void 0) return prefetched;
  return yield* nativePatch(ctx, ref, item, options);
});
const files = fnUntraced(function* (ctx, ref, list, map, batch, options) {
  const untracked = yield* untrackedBatch(
    ctx,
    list.filter(
      (item) => item.code === "??" || !ref || !options?.target && item.status === "added" && !map.has(item.file)
    ).map((item) => item.file),
    options ?? {}
  );
  const next = [];
  let total = 0;
  let capped = false;
  for (const item of list.toSorted((a, b) => a.file.localeCompare(b.file))) {
    const stat = map.get(item.file) ?? (!options?.target && item.status === "added" ? untracked.stats.get(item.file) ?? (yield* ctx.git.statUntracked(ctx.worktree, item.file)) : void 0);
    const patch = yield* patchForItem(ctx, ref, item, batch, untracked.patches, capped, options);
    const result = capped ? { patch, capped: true } : totalPatch(item.file, patch, total);
    capped = capped || result.capped;
    if (!capped) {
      total += Buffer.byteLength(result.patch);
      capped = total >= MAX_TOTAL_PATCH_BYTES;
    }
    next.push({
      file: item.file,
      patch: result.patch,
      additions: stat?.additions ?? 0,
      deletions: stat?.deletions ?? 0,
      status: item.status
    });
  }
  return next;
});
const diffAgainstRef = fnUntraced(function* (ctx, ref, options) {
  const [list, stats, extra] = yield* all(
    [
      ctx.git.diff(ctx.directory, ref, options?.target),
      ctx.git.stats(ctx.directory, ref, options?.target),
      options?.target ? succeed({ list: [], more: void 0 }) : statusItems(ctx, options?.untracked)
    ],
    { concurrency: 3 }
  );
  const rows = yield* files(
    ctx,
    ref,
    merge(
      list,
      extra.list.filter((item) => item.code === "??")
    ),
    nums(stats),
    yield* batchPatches(ctx, ref, list, options),
    options
  );
  return withMore(rows, extra.more);
});
const track = fnUntraced(function* (ctx, ref, options) {
  if (!ref) {
    const status = yield* statusItems(ctx, options?.untracked);
    return withMore(yield* files(ctx, ref, status.list, /* @__PURE__ */ new Map(), emptyBatch(), options), status.more);
  }
  return yield* diffAgainstRef(ctx, ref, options);
});

export { Plugin };
