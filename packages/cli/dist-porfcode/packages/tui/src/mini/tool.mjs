import os__default from 'os';
import path__default from 'path';
import stripAnsi from '../../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import { LANGUAGE_EXTENSIONS } from '../util/filetype.mjs';
import { titlecase } from '../util/locale.mjs';
import { canonicalToolName, toolDisplayMetadata, toolDisplayContent, primitiveInputSummary, webSearchProviderLabel, finiteNumber } from '../util/tool-display.mjs';
import { formatPath } from '../util/path-format.mjs';
import { isRecord } from '../util/record.mjs';
import { parseTodos, todoMarker } from '../util/todo.mjs';
import { duration } from '../../../util/src/duration.mjs';

function dict(v) {
  return isRecord(v) ? { ...v } : {};
}
function props(frame2) {
  return {
    input: frame2.input,
    metadata: frame2.meta,
    frame: frame2
  };
}
function text(v) {
  return typeof v === "string" ? v : "";
}
function toolOutputText(name, content) {
  if (!content) return "";
  if (canonicalToolName(name) === "shell") return content.find((item) => item.type === "text")?.text ?? "";
  const joined = content.flatMap((item) => item.type === "text" && item.text ? [item.text] : []).join("\n");
  if (canonicalToolName(name) === "read") return readDisplayText(joined) ?? joined;
  return joined;
}
function readDisplayText(text2) {
  if (!text2.startsWith("{")) return void 0;
  const parsed = (() => {
    try {
      return JSON.parse(text2);
    } catch {
      return void 0;
    }
  })();
  const envelope = dict(parsed);
  if (typeof envelope.content === "string" && (envelope.type === "text-page" || envelope.encoding === "utf8"))
    return envelope.content;
  if (!Array.isArray(envelope.entries)) return void 0;
  return envelope.entries.flatMap((entry) => {
    if (typeof entry === "string") return [entry];
    const path2 = dict(entry).path;
    return typeof path2 === "string" ? [path2] : [];
  }).join("\n");
}
function normalizeInput(name, value) {
  const input = dict(value);
  const path2 = typeof input.path === "string" ? input.path : text(input.filePath);
  const agent = typeof input.agent === "string" ? input.agent : text(input.subagent_type);
  return {
    ...input,
    ...["read", "write", "edit", "lsp"].includes(name) && path2 ? { path: path2 } : {},
    ...name === "subagent" && agent ? { agent } : {}
  };
}
function normalizeFile(value) {
  const file = dict(value);
  const name = text(file.file) || text(file.relativePath) || text(file.filePath);
  if (!name) return;
  const legacy = text(file.type);
  const status = text(file.status) || (legacy === "add" ? "added" : legacy === "delete" ? "deleted" : legacy === "update" ? "modified" : legacy === "move" ? "moved" : legacy);
  const patch = typeof file.patch === "string" ? file.patch : void 0;
  const deletions = finiteNumber(file.deletions);
  return {
    ...file,
    file: name,
    ...status === "moved" && text(file.filePath) ? { from: text(file.filePath) } : {},
    ...status ? { status } : {},
    ...patch === void 0 ? {} : { patch },
    ...deletions === void 0 ? {} : { deletions }
  };
}
function normalizeMetadata(name, value) {
  const metadata = dict(value);
  const files = list(metadata.files).flatMap((item) => {
    const file = normalizeFile(item);
    return file ? [file] : [];
  });
  const sessionID = text(metadata.sessionID) || text(metadata.sessionId);
  return {
    ...metadata,
    ...["edit", "patch"].includes(name) && Array.isArray(metadata.files) ? { files } : {},
    ...name === "subagent" && sessionID ? { sessionID } : {}
  };
}
function normalizeTool(tool) {
  const name = canonicalToolName(tool.name);
  if (tool.state.status === "streaming") return { ...tool, name };
  return {
    ...tool,
    name,
    state: {
      ...tool.state,
      input: normalizeInput(name, tool.state.input),
      metadata: normalizeMetadata(name, toolDisplayMetadata(tool.state))
    }
  };
}
function list(v) {
  if (!Array.isArray(v)) {
    return [];
  }
  return v;
}
function span(frame2) {
  const start = frame2.time.start;
  const end = frame2.time.end;
  if (start === void 0 || end === void 0 || end <= start) {
    return "";
  }
  return duration(end - start);
}
function fail(ctx) {
  const error = toolError(ctx);
  if (error) {
    return `✖ ${ctx.name} failed: ${error}`;
  }
  return `✖ ${ctx.name} failed`;
}
function toolError(ctx) {
  if (ctx.error) {
    return ctx.error;
  }
  const state = text(ctx.state.error).trim();
  if (state) {
    return state;
  }
  return ctx.raw.trim();
}
function fallbackStart(ctx) {
  const extra = primitiveInputSummary(ctx.input);
  if (!extra) {
    return `⚙ ${ctx.name}`;
  }
  return `⚙ ${ctx.name} ${extra}`;
}
function fallbackFinal(ctx) {
  if (ctx.status === "error") {
    return fail(ctx);
  }
  if (ctx.status && ctx.status !== "completed") {
    return ctx.raw.trim();
  }
  const time = span(ctx);
  if (!time) {
    return `${ctx.name} completed`;
  }
  return `${ctx.name} completed · ${time}`;
}
function toolPath(input, opts = {}) {
  return formatPath(input, {
    base: opts.directory ?? process.cwd(),
    home: opts.home ? os__default.homedir() : void 0,
    forwardSlashes: true
  });
}
function displayPath(p, input, opts = {}) {
  return toolPath(input, { ...opts, directory: p.frame.directory });
}
function fallbackInline(ctx) {
  const title = Object.keys(ctx.input).length > 0 ? JSON.stringify(ctx.input) : "Unknown";
  return {
    icon: "⚙",
    title: `${ctx.name} ${title}`
  };
}
function count(n, label) {
  return `${n} ${label}${n === 1 ? "" : "es"}`;
}
function runGlob(p) {
  const root = p.input.path ?? "";
  const title = `Glob "${p.input.pattern ?? ""}"`;
  const suffix = root ? `in ${displayPath(p, root)}` : "";
  const matches = p.metadata.count;
  const description = matches === void 0 ? suffix : `${suffix}${suffix ? " · " : ""}${count(matches, "match")}`;
  return {
    icon: "✱",
    title,
    ...description && { description }
  };
}
function runGrep(p) {
  const root = p.input.path ?? "";
  const title = `Grep "${p.input.pattern ?? ""}"`;
  const suffix = root ? `in ${displayPath(p, root)}` : "";
  const matches = p.metadata.matches;
  const description = matches === void 0 ? suffix : `${suffix}${suffix ? " · " : ""}${count(matches, "match")}`;
  return {
    icon: "✱",
    title,
    ...description && { description }
  };
}
function runList(p) {
  const dir = text(dict(p.input).path);
  return {
    icon: "→",
    title: dir ? `List ${displayPath(p, dir)}` : "List"
  };
}
function runRead(p) {
  const file = displayPath(p, p.input.path);
  const description = primitiveInputSummary(p.frame.input, ["path"]) || void 0;
  return {
    icon: "→",
    title: `Read ${file}`,
    ...description && { description }
  };
}
function runWrite(p) {
  return {
    icon: "←",
    title: `Write ${displayPath(p, p.input.path)}`,
    mode: "block",
    body: p.frame.status === "completed" ? p.frame.output : void 0
  };
}
function runWebfetch(p) {
  const url = p.input.url ?? "";
  return {
    icon: "%",
    title: url ? `WebFetch ${url}` : "WebFetch"
  };
}
function runEdit(p) {
  const file = list(p.metadata.files)[0];
  return {
    icon: "←",
    title: `Edit ${displayPath(p, p.input.path)}`,
    mode: "block",
    body: file?.patch ?? p.metadata.diff
  };
}
function runWebSearch(p) {
  const title = webSearchProviderLabel(p.metadata.provider);
  return {
    icon: "◈",
    title: p.input.query ? `${title} "${p.input.query}"` : title
  };
}
function runTask(p) {
  const kind = titlecase(p.input.agent || "unknown");
  const desc = p.input.description;
  const icon = p.frame.status === "error" ? "✗" : p.frame.status === "running" ? "•" : "✓";
  return {
    icon,
    title: desc || `${kind} Subagent`,
    description: desc ? `${kind} Agent` : void 0
  };
}
function runSkill(p) {
  const name = p.metadata.name ?? p.input.id ?? "";
  return {
    icon: "→",
    title: `Skill "${name}"`
  };
}
function runPatch(p) {
  const files = p.metadata.files?.length ?? 0;
  if (files === 0) {
    return {
      icon: "%",
      title: "Patch"
    };
  }
  return {
    icon: "%",
    title: `Patch ${files} file${files === 1 ? "" : "s"}`
  };
}
function runTodo(p) {
  return {
    icon: "#",
    title: "Todos",
    mode: "block",
    body: parseTodos(p.frame.input.todos).map((item) => `${todoMarker(item.status)} ${item.content}`).join("\n")
  };
}
function runQuestion(p) {
  const total = list(p.frame.input.questions).length;
  return {
    icon: "→",
    title: `Asked ${total} question${total === 1 ? "" : "s"}`
  };
}
function runInvalid(p) {
  return {
    icon: "✗",
    title: "Invalid Tool",
    mode: "block",
    body: p.frame.status === "completed" ? p.frame.output : void 0
  };
}
function runBatch(p) {
  const calls = list(dict(p.input).tool_calls).length;
  return {
    icon: "#",
    title: calls > 0 ? `Batch ${calls} tool${calls === 1 ? "" : "s"}` : "Batch",
    mode: "block",
    body: p.frame.status === "completed" ? p.frame.output : void 0
  };
}
function lspTitle(input, opts = {}) {
  const op = input.operation || "request";
  const file = input.path ? toolPath(input.path, opts) : "";
  const line = typeof input.line === "number" ? input.line : void 0;
  const char = typeof input.character === "number" ? input.character : void 0;
  const pos = line !== void 0 && char !== void 0 ? `:${line}:${char}` : "";
  if (!file) {
    return `LSP ${op}`;
  }
  return `LSP ${op} ${file}${pos}`;
}
function runLsp(p) {
  return {
    icon: "→",
    title: lspTitle(p.input, { directory: p.frame.directory })
  };
}
function patchTitle(file, directory) {
  if (file.status === "added") {
    return `# Created ${toolPath(file.file, { directory })}`;
  }
  if (file.status === "deleted") {
    return `# Deleted ${toolPath(file.file, { directory })}`;
  }
  if (file.status === "moved") {
    return `# Moved ${toolPath(file.from, { directory })} -> ${toolPath(file.file, { directory })}`;
  }
  return `# Patched ${toolPath(file.file, { directory })}`;
}
function snapWrite(p) {
  const file = p.input.path || "";
  const content = p.input.content || "";
  if (!file && !content) {
    return void 0;
  }
  return {
    kind: "code",
    title: `# Wrote ${displayPath(p, file)}`,
    content,
    file
  };
}
function snapEdit(p) {
  const item = list(p.metadata.files)[0];
  const file = item?.file || p.input.path || "";
  const diff = item?.patch || p.metadata.diff || "";
  if (!file || !diff.trim()) {
    return void 0;
  }
  return {
    kind: "diff",
    items: [
      {
        title: `# Edited ${displayPath(p, file)}`,
        diff,
        file
      }
    ]
  };
}
function snapPatch(p) {
  const files = list(p.frame.meta.files);
  if (files.length === 0) {
    return void 0;
  }
  const items = files.flatMap((file) => {
    if (!file || typeof file !== "object") {
      return [];
    }
    const diff = typeof file.patch === "string" ? file.patch : "";
    if (!diff.trim()) {
      return [];
    }
    const name = file.file;
    return [
      {
        title: patchTitle(file, p.frame.directory),
        diff,
        file: name,
        deletions: typeof file.deletions === "number" ? file.deletions : 0
      }
    ];
  });
  if (items.length !== files.length) {
    return void 0;
  }
  return {
    kind: "diff",
    items
  };
}
function snapTask(p) {
  const kind = titlecase(p.input.agent || "general");
  const desc = p.input.description;
  const rows = [desc].filter((item) => Boolean(item));
  return {
    kind: "task",
    title: `# ${kind} Subagent`,
    rows,
    tail: ""
  };
}
function snapTodo(p) {
  return {
    kind: "todo",
    items: parseTodos(p.frame.input.todos)
  };
}
function snapQuestion(p) {
  const answers = list(p.frame.meta.answers);
  const items = list(p.frame.input.questions).map((item, i) => {
    const answer = list(answers[i]).filter((entry) => typeof entry === "string");
    return {
      question: item.question || `Question ${i + 1}`,
      answer: answer.length > 0 ? answer.join(", ") : "(no answer)"
    };
  });
  return {
    kind: "question",
    items,
    tail: ""
  };
}
function scrollBashStart(p) {
  const cmd = p.input.command ?? "";
  const wd = p.input.workdir ?? "";
  const formatted = wd && wd !== "." ? displayPath(p, wd, { home: true }) : "";
  const dir = formatted === "." ? "" : formatted;
  if (cmd && !dir) {
    return `$ ${cmd}`;
  }
  if (!cmd) {
    return dir ? `${dir}$` : "";
  }
  return `${dir}$ ${cmd}`;
}
function scrollBashProgress(p) {
  const out = stripAnsi(p.frame.raw);
  const cmd = (p.input.command ?? "").trim();
  const fmt = (text2) => {
    const body = text2.replace(/^\n+/, "").replace(/\n+$/, "");
    return body ? `
${body}` : "";
  };
  if (!cmd) {
    return out.replace(/\n+$/, "");
  }
  const wdRaw = (p.input.workdir ?? "").trim();
  const wd = wdRaw ? displayPath(p, wdRaw, { home: true }) : "";
  const lines = out.split("\n");
  const first = (lines[0] || "").trim();
  const second = (lines[1] || "").trim();
  if (wd && (first === wd || first === wdRaw) && second === cmd) {
    return fmt(lines.slice(2).join("\n"));
  }
  if (first === cmd || first === `$ ${cmd}`) {
    return fmt(lines.slice(1).join("\n"));
  }
  if (wd && (first === `${wd} ${cmd}` || first === `${wdRaw} ${cmd}`)) {
    return fmt(lines.slice(1).join("\n"));
  }
  return fmt(out);
}
function scrollShellFinal(p) {
  if (p.frame.status === "error") {
    return fail(p.frame);
  }
  const code = p.metadata.exit;
  const time = span(p.frame);
  if (code === void 0) {
    if (!time) {
      return "shell completed";
    }
    return `shell completed · ${time}`;
  }
  return `shell completed (exit ${code})${time ? ` · ${time}` : ""}`;
}
function scrollReadStart(p) {
  const file = displayPath(p, p.input.path);
  const extra = primitiveInputSummary(p.frame.input, ["path"]);
  const tail = extra ? ` ${extra}` : "";
  return `→ Read ${file}${tail}`.trim();
}
function scrollWriteStart(_) {
  return "";
}
function scrollEditStart(_) {
  return "";
}
function scrollPatchStart(_) {
  return "";
}
function patchLine(file, directory) {
  if (file.status === "added") {
    return `+ Created ${toolPath(file.file, { directory })}`;
  }
  if (file.status === "deleted") {
    return `- Deleted ${toolPath(file.file, { directory })}`;
  }
  if (file.status === "moved") {
    return `→ Moved ${toolPath(file.from, { directory })} → ${toolPath(file.file, { directory })}`;
  }
  return `~ Patched ${toolPath(file.file, { directory })}`;
}
function scrollPatchFinal(p) {
  if (p.frame.status === "error") {
    return fail(p.frame);
  }
  const files = list(p.frame.meta.files);
  if (files.length === 0) {
    const time = span(p.frame);
    if (!time) {
      return "patch";
    }
    return `patch · ${time}`;
  }
  const showModified = !files.some((file) => file?.status && file.status !== "modified");
  const shown = files.filter((file) => showModified || file.status !== "modified");
  const rows = shown.slice(0, 6).map((file) => patchLine(file, p.frame.directory));
  if (shown.length > 6) {
    rows.push(`… and ${shown.length - 6} more`);
  }
  if (rows.length > 0) {
    return rows.join("\n");
  }
  return patchLine(files[0], p.frame.directory);
}
function scrollTaskStart(_) {
  return "";
}
function taskResult(output) {
  if (!output.trim()) {
    return void 0;
  }
  const match = output.match(/<task_result>\s*([\s\S]*?)\s*<\/task_result>/);
  if (match) {
    return match[1].trim() || void 0;
  }
  const next = output.split("\n").filter((line) => !line.startsWith("task_id:")).join("\n").trim();
  return next || void 0;
}
function scrollTaskFinal(p) {
  if (p.frame.status === "error") {
    return fail(p.frame);
  }
  const kind = titlecase(p.input.agent || "general");
  const row = p.input.description;
  if (!row) {
    return `# ${kind} Subagent`;
  }
  return `# ${kind} Subagent
${row}`;
}
function scrollTodoStart(_) {
  return "";
}
function scrollQuestionStart(_) {
  return "";
}
function scrollQuestionFinal(p) {
  const q = p.input.questions ?? [];
  const a = p.metadata.answers ?? [];
  const time = span(p.frame);
  if (q.length === 0) {
    if (!time) {
      return "0 questions";
    }
    return `0 questions · ${time}`;
  }
  const rows = [];
  for (const [i, item] of q.slice(0, 4).entries()) {
    const prompt = item.question;
    const reply = a[i] ?? [];
    rows.push(`? ${prompt || `Question ${i + 1}`}`);
    rows.push(`  ${reply.length > 0 ? reply.join(", ") : "(no answer)"}`);
  }
  if (q.length > 4) {
    rows.push(`… and ${q.length - 4} more`);
  }
  return rows.join("\n");
}
function scrollLspStart(p) {
  return `→ ${lspTitle(p.input, { directory: p.frame.directory })}`;
}
function scrollSkillStart(p) {
  return `→ Skill "${p.metadata.name ?? p.input.id ?? ""}"`;
}
function scrollGlobStart(p) {
  const pattern = p.input.pattern ?? "";
  const head = pattern ? `✱ Glob "${pattern}"` : "✱ Glob";
  const dir = p.input.path ?? "";
  if (!dir) {
    return head;
  }
  return `${head} in ${displayPath(p, dir)}`;
}
function scrollGlobFinal(p) {
  return toolError(p.frame) || fail(p.frame);
}
function scrollGrepStart(p) {
  const pattern = p.input.pattern ?? "";
  const head = pattern ? `✱ Grep "${pattern}"` : "✱ Grep";
  const dir = p.input.path ?? "";
  if (!dir) {
    return head;
  }
  return `${head} in ${displayPath(p, dir)}`;
}
function scrollListStart(p) {
  const dir = text(dict(p.input).path);
  if (!dir) {
    return "→ List";
  }
  return `→ List ${displayPath(p, dir)}`;
}
function scrollWebfetchStart(p) {
  const url = p.input.url ?? "";
  if (!url) {
    return "% WebFetch";
  }
  return `% WebFetch ${url}`;
}
function scrollWebSearchStart(p) {
  const title = webSearchProviderLabel(p.metadata.provider);
  const query = p.input.query ?? "";
  if (!query) {
    return `◈ ${title}`;
  }
  return `◈ ${title} "${query}"`;
}
const TOOL_RULES = {
  invalid: {
    view: {
      output: true,
      final: false
    },
    run: runInvalid,
    scroll: {
      start: () => ""
    }
  },
  shell: {
    view: {
      output: true,
      final: false
    },
    run: runShell,
    scroll: {
      start: scrollBashStart,
      progress: scrollBashProgress,
      final: scrollShellFinal
    }
  },
  write: {
    view: {
      output: false,
      final: true,
      snap: "code"
    },
    run: runWrite,
    snap: snapWrite,
    scroll: {
      start: scrollWriteStart
    }
  },
  edit: {
    view: {
      output: false,
      final: true,
      snap: "diff"
    },
    run: runEdit,
    snap: snapEdit,
    scroll: {
      start: scrollEditStart
    }
  },
  patch: {
    view: {
      output: false,
      final: true,
      snap: "diff"
    },
    run: runPatch,
    snap: snapPatch,
    scroll: {
      start: scrollPatchStart,
      final: scrollPatchFinal
    }
  },
  batch: {
    view: {
      output: true,
      final: false
    },
    run: runBatch,
    scroll: {
      start: () => ""
    }
  },
  subagent: {
    view: {
      output: false,
      final: true,
      snap: "structured"
    },
    run: runTask,
    snap: snapTask,
    scroll: {
      start: scrollTaskStart,
      final: scrollTaskFinal
    }
  },
  todowrite: {
    view: {
      output: false,
      final: true,
      snap: "structured"
    },
    run: runTodo,
    snap: snapTodo,
    scroll: {
      start: scrollTodoStart
    }
  },
  question: {
    view: {
      output: false,
      final: true,
      snap: "structured"
    },
    run: runQuestion,
    snap: snapQuestion,
    scroll: {
      start: scrollQuestionStart,
      final: scrollQuestionFinal
    }
  },
  read: {
    view: {
      output: false,
      final: false
    },
    run: runRead,
    scroll: {
      start: scrollReadStart
    }
  },
  glob: {
    view: {
      output: false,
      final: false
    },
    run: runGlob,
    scroll: {
      start: scrollGlobStart,
      final: scrollGlobFinal
    }
  },
  grep: {
    view: {
      output: false,
      final: false
    },
    run: runGrep,
    scroll: {
      start: scrollGrepStart
    }
  },
  list: {
    view: {
      output: false,
      final: false
    },
    run: runList,
    scroll: {
      start: scrollListStart
    }
  },
  lsp: {
    view: {
      output: false,
      final: false
    },
    run: runLsp,
    scroll: {
      start: scrollLspStart
    }
  },
  webfetch: {
    view: {
      output: false,
      final: false
    },
    run: runWebfetch,
    scroll: {
      start: scrollWebfetchStart
    }
  },
  websearch: {
    view: {
      output: false,
      final: false
    },
    run: runWebSearch,
    scroll: {
      start: scrollWebSearchStart
    }
  },
  skill: {
    view: {
      output: false,
      final: false
    },
    run: runSkill,
    scroll: {
      start: scrollSkillStart
    }
  }
};
function key(name) {
  return Object.prototype.hasOwnProperty.call(TOOL_RULES, name);
}
function rule(name) {
  if (!name || !key(name)) {
    return void 0;
  }
  return TOOL_RULES[name];
}
function frame(part, directory) {
  const tool = normalizeTool(part);
  if (tool.state.status === "streaming")
    return {
      directory,
      raw: tool.state.input,
      name: tool.name,
      input: {},
      meta: {},
      state: dict(tool.state),
      status: tool.state.status,
      error: "",
      output: "",
      time: { start: tool.time.created }
    };
  const output = toolOutputText(tool.name, toolDisplayContent(tool.state));
  return {
    directory,
    raw: output,
    name: tool.name,
    input: normalizeInput(tool.name, tool.state.input),
    meta: normalizeMetadata(tool.name, tool.state.metadata),
    state: dict(tool.state),
    status: tool.state.status,
    error: tool.state.status === "error" ? tool.state.error.message : "",
    output,
    time: {
      start: tool.time.ran ?? tool.time.created,
      end: tool.time.completed
    }
  };
}
function toolFrame(commit, raw) {
  const current = commit.part ? frame(commit.part, commit.directory) : void 0;
  return {
    directory: commit.directory,
    raw,
    name: canonicalToolName(commit.tool || current?.name || "tool"),
    input: current?.input ?? {},
    meta: current?.meta ?? {},
    state: current?.state ?? {},
    status: commit.toolState ?? current?.status ?? "",
    error: (commit.toolError ?? current?.error ?? "").trim(),
    output: current?.output ?? raw,
    time: current?.time ?? {}
  };
}
function runShell(p) {
  return {
    icon: "$",
    title: p.input.command || "",
    mode: "block",
    body: p.frame.status === "completed" ? p.frame.output.trim() : void 0
  };
}
function toolView(name) {
  return rule(name ? canonicalToolName(name) : void 0)?.view ?? {
    output: true,
    final: true
  };
}
function toolStructuredFinal(commit) {
  const state = commit.toolState ?? commit.part?.state.status;
  return commit.kind === "tool" && commit.phase === "final" && state === "completed" && Boolean(toolView(commit.tool ?? commit.part?.name).snap);
}
function toolInlineInfo(part, directory) {
  const ctx = frame(part, directory);
  const draw = rule(ctx.name)?.run;
  try {
    if (draw) {
      return draw(props(ctx));
    }
  } catch {
    return fallbackInline(ctx);
  }
  return fallbackInline(ctx);
}
function toolScroll(phase, ctx) {
  const draw = rule(ctx.name)?.scroll?.[phase];
  try {
    if (draw) {
      return draw(props(ctx));
    }
  } catch {
    if (phase === "start") {
      return fallbackStart(ctx);
    }
    if (phase === "progress") {
      return ctx.raw;
    }
    return fallbackFinal(ctx);
  }
  if (phase === "start") {
    return fallbackStart(ctx);
  }
  if (phase === "progress") {
    return ctx.raw;
  }
  return fallbackFinal(ctx);
}
function toolSnapshot(commit, raw) {
  const ctx = toolFrame(commit, raw);
  const draw = rule(ctx.name)?.snap;
  if (!draw) {
    return void 0;
  }
  try {
    return draw(props(ctx));
  } catch {
    return void 0;
  }
}
function textBody(content) {
  if (!content) {
    return void 0;
  }
  return {
    type: "text",
    content
  };
}
function markdownBody(content) {
  if (!content) {
    return void 0;
  }
  return {
    type: "markdown",
    content
  };
}
function structuredBody(commit, raw) {
  const snap = toolSnapshot(commit, raw);
  if (!snap) {
    return void 0;
  }
  return {
    type: "structured",
    snapshot: snap
  };
}
const STRUCTURED_FALLBACK_LENGTH = 4096;
function structuredFallback(value) {
  if (Object.keys(value).length === 0) return;
  const content = JSON.stringify(value, null, 2);
  if (!content) return;
  const suffix = "\n… [truncated]";
  return {
    type: "code",
    content: content.length <= STRUCTURED_FALLBACK_LENGTH ? content : content.slice(0, STRUCTURED_FALLBACK_LENGTH - suffix.length) + suffix,
    filetype: "json"
  };
}
function shellOutput(command, raw) {
  const body = stripAnsi(raw).replace(/^\n+/, "").replace(/\n+$/, "");
  if (!body) {
    return void 0;
  }
  if (!command) {
    return body;
  }
  return `
${body}`;
}
function toolEntryBody(commit, raw, options) {
  if (commit.shell) {
    if (commit.phase === "start") {
      return textBody(`$ ${commit.shell.command}`);
    }
    if (commit.phase === "progress") {
      return textBody(shellOutput(commit.shell.command, raw) ?? "");
    }
    if (commit.toolState === "error") {
      const ctx2 = toolFrame(commit, raw);
      return textBody(toolScroll("final", ctx2));
    }
    return void 0;
  }
  const ctx = toolFrame(commit, raw);
  const view = toolView(ctx.name);
  if (ctx.name === "shell" && commit.phase === "progress" && options?.shellOutput === false) return void 0;
  if (ctx.name === "subagent") {
    if (commit.phase === "start") {
      return void 0;
    }
    if (commit.phase === "final" && ctx.status === "completed" && ctx.meta.status !== "running") {
      const result = taskResult(ctx.output);
      if (result) {
        return markdownBody(result);
      }
    }
  }
  if (commit.phase === "progress" && !view.output) {
    return void 0;
  }
  if (commit.phase === "final") {
    if (ctx.status === "error") {
      return textBody(toolScroll("final", ctx));
    }
    if (!view.final) {
      return void 0;
    }
    if (ctx.status && ctx.status !== "completed") {
      return textBody(ctx.raw.trim());
    }
    if (toolStructuredFinal(commit)) {
      return structuredBody(commit, raw) ?? textBody(toolScroll("final", ctx));
    }
    if (!rule(ctx.name) && !ctx.output.trim()) {
      return structuredFallback(ctx.meta) ?? textBody(toolScroll("final", ctx));
    }
  }
  return textBody(toolScroll(commit.phase, ctx));
}
function toolFiletype(input) {
  if (!input) {
    return void 0;
  }
  const ext = path__default.extname(input);
  const lang = LANGUAGE_EXTENSIONS[ext];
  if (["typescriptreact", "javascriptreact", "javascript"].includes(lang)) {
    return "typescript";
  }
  return lang;
}

export { canonicalToolName, normalizeTool, readDisplayText, toolEntryBody, toolFiletype, toolInlineInfo, toolOutputText, toolPath, toolScroll, toolStructuredFinal, toolView };
